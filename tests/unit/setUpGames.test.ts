// Games that start from a set-up position, or with Black to move.
import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { getGameId } from "@/lib/coachHistory";
import { noteMove, summarize } from "@/lib/coachSummary";
import { buildGameReport, formatMoveLabel } from "@/lib/gameReport";
import { MoveClassification as C } from "@/types/enums";
import { GameEval, LineEval } from "@/types/eval";

const play = (start: string | undefined, moves: string) => {
  const game = new Chess(start);
  moves.split(" ").forEach((m) => game.move(m));
  return game;
};
const line = (pv: string[], cp: number): LineEval => ({
  pv,
  cp,
  depth: 16,
  multiPv: 1,
});
const BLACK_FIRST = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40";

describe("move numbers", () => {
  it("in the report count from the position's own number", () => {
    const game = play(BLACK_FIRST, "Kd7 e4 Kd6");
    const positions = [0, 1, 2, 3].map(() => ({ lines: [line(["e2e4"], 0)] }));
    const { moves } = buildGameReport(game, { positions } as GameEval, "w");
    expect(moves.map(formatMoveLabel)).toEqual([
      "40... Kd7",
      "41. e4",
      "41... Kd6",
    ]);
  });

  it("in the coach's notes do too", () => {
    const game = play(BLACK_FIRST, "Kd7");
    const { best } = summarize(game, { ratings: { 1: C.Perfect } });
    expect(best?.label).toBe("40... Kd7");

    const { mistakes } = noteMove({}, game, {
      fenBefore: BLACK_FIRST,
      uci: "e8d7",
      classification: C.Blunder,
      linesBefore: [line(["e8e7"], 0)],
      lineAfter: line(["e2e4"], 900),
      isStudent: true,
    });
    expect(mistakes?.[0]).toMatchObject({ label: "40... Kd7", color: "b" });
  });
});

describe("game ids", () => {
  it("differ when the same moves start from different positions", () => {
    const a = play("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", "e4");
    const b = play("4k3/7p/8/8/8/8/4P3/4K3 w - - 0 1", "e4");
    expect(getGameId(a)).not.toBe(getGameId(b));
  });

  it("stay what they were for normal games, or saved reviews get lost", () => {
    const game = play(undefined, "e4 e5 Nf3");
    expect(getGameId(game)).toBe("mggvz5");
    game.setHeader("FEN", new Chess().fen());
    expect(getGameId(game)).toBe("mggvz5");
  });
});
