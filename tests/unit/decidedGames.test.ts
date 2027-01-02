// Real moves from real games where one side was already far ahead, with what
// the engine said about them. There the winning chances hardly move, so giving
// the queen away used to be called "excellent".
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  getMovesClassification,
  withFreshLabels,
} from "@/lib/engine/helpers/moveClassification";
import { uciMoveParams } from "@/lib/chess";
import { reviewGame } from "@/lib/commentary";
import { MoveClassification as C } from "@/types/enums";
import { GameEval, LineEval } from "@/types/eval";

interface Case {
  san: string;
  label: string; // checked by hand
  fen: string;
  uci: string;
  before: LineEval[];
  bestMove?: string;
  after: LineEval;
}

const cases: Case[] = JSON.parse(
  readFileSync(
    new URL("../fixtures/decidedGames.json", import.meta.url),
    "utf8"
  )
);

const rate = ({
  fen,
  uci,
  before,
  bestMove,
  after,
}: Omit<Case, "san" | "label">) => {
  const game = new Chess(fen);
  game.move(uciMoveParams(uci));
  return getMovesClassification(
    [{ lines: before, bestMove }, { lines: [after] }],
    [uci],
    [fen, game.fen()]
  )[1].moveClassification;
};

describe("moves in a decided game", () => {
  it.each(cases)("$san in $fen is $label", (c) => {
    expect(rate(c)).toBe(c.label);
  });

  it("never calls the queen for a knight excellent, however deep it looks", () => {
    const queen = cases.filter((c) => c.san === "Qxe2");
    expect(new Set(queen.map((c) => c.before[0].depth)).size).toBe(5);
    for (const c of queen) expect(rate(c)).toBe(C.Okay);
  });

  // White mates in two with the rook, or gives the queen first.
  const line = (mate: number, pv: string): LineEval => ({
    pv: pv.split(" "),
    mate,
    depth: 16,
    multiPv: 1,
  });
  const mating = {
    fen: "r5k1/5ppp/8/8/8/2Q5/PP2BPPP/R4RK1 w - - 0 1",
    uci: "c3a5",
    before: [line(2, "e2f3 h7h6 f3a8"), line(2, "e2c4 h7h6 c4b3")],
  };

  it("doesn't call it excellent to hang the queen and mate much later", () => {
    const after = line(14, "a8a5 g1h1 a5a8 f1d1 a8b8 e2f3");
    expect(rate({ ...mating, after })).toBe(C.Okay);
  });

  it("keeps a sacrifice that mates just as soon excellent", () => {
    const after = line(2, "a8a5 g1h1 a5a8 f1d1 a8b8 e2f3");
    expect(rate({ ...mating, after })).toBe(C.Excellent);
  });

  it("says which piece goes, not just that another one is safe", () => {
    const c = cases.find((c) => c.san === "Qf6")!;
    const move = new Chess(c.fen).move(uciMoveParams(c.uci));
    const says = (student: "w" | "b") =>
      reviewGame({
        moves: [move],
        positions: [
          { lines: c.before },
          { lines: [c.after], moveClassification: C.Okay },
        ],
        student,
      })[0]?.text;
    expect(says("b")).toContain("White can take your rook on a8");
    expect(says("w")).toContain("You can take the rook on a8");
  });

  it("a review saved with the old label gets the new one when it opens", () => {
    const c = cases.find((c) => c.san === "Qxe2")!;
    const game = new Chess(c.fen);
    game.move(uciMoveParams(c.uci));
    const saved = {
      accuracy: { white: 50, black: 90 },
      positions: [
        { lines: c.before, bestMove: c.bestMove },
        { lines: [c.after], moveClassification: C.Excellent },
      ],
    } as unknown as GameEval;
    const opened = withFreshLabels(game, saved);
    expect(opened.positions[1].moveClassification).toBe(C.Okay);
    expect(opened.accuracy).toEqual(saved.accuracy);
    // Not this game's review, or a damaged one: left as it was.
    expect(withFreshLabels(new Chess(), saved)).toBe(saved);
    const broken = { ...saved, positions: [{}, {}] } as unknown as GameEval;
    expect(withFreshLabels(game, broken)).toBe(broken);
  });
});
