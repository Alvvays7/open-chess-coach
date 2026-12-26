import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import weights from "@/data/humanMoves.json";
import {
  chances,
  describeMoves,
  FEATURES,
  pickHumanMove,
  weightsAt,
} from "@/lib/humanMoves";
import { LineEval } from "@/types/eval";

// One line per legal move, all worth `cp` unless told otherwise.
const linesFor = (
  game: Chess,
  special: Record<string, Partial<LineEval>> = {},
  cp = 0
): LineEval[] =>
  game.moves({ verbose: true }).map((m) => ({
    pv: [m.lan],
    depth: 8,
    multiPv: 1,
    ...(special[m.lan] ?? { cp }),
  }));

const chanceOf = (
  game: Chess,
  lines: LineEval[],
  rating: number,
  uci: string
) => {
  const moves = describeMoves(game, lines);
  return chances(moves, weightsAt(rating))[
    moves.findIndex((m) => m.uci === uci)
  ];
};

describe("the coach picking moves like a person", () => {
  // 1. e4 d6 2. Qg4: Bxg4 wins the queen.
  const queenHangs = new Chess();
  ["e4", "d6", "Qg4"].forEach((m) => queenHangs.move(m));
  const lines = linesFor(queenHangs, { c8g4: { cp: -900 } }, 30);

  it("has one weight for each feature", () => {
    expect(weights.base).toHaveLength(FEATURES.length);
    expect(weights.slope).toHaveLength(FEATURES.length);
    expect(describeMoves(queenHangs, lines)[0].x).toHaveLength(FEATURES.length);
  });

  it("usually takes a free queen, more surely the stronger he is", () => {
    const weak = chanceOf(queenHangs, lines, 400, "c8g4");
    const strong = chanceOf(queenHangs, lines, 1400, "c8g4");
    expect(weak).toBeGreaterThan(0.5);
    expect(weak).toBeLessThan(1);
    expect(strong).toBeGreaterThan(weak);
  });

  it("reads Black's scores from Black's side", () => {
    const flipped = linesFor(queenHangs, { c8g4: { cp: 900 } }, 30);
    expect(chanceOf(queenHangs, flipped, 1000, "c8g4")).toBeLessThan(
      chanceOf(queenHangs, lines, 1000, "c8g4")
    );
  });

  it("follows the odds, and always gives a legal move", () => {
    const legal = queenHangs.moves({ verbose: true }).map((m) => m.lan);
    for (const r of [0, 0.25, 0.5, 0.75, 0.999999, 1])
      expect(legal).toContain(pickHumanMove(queenHangs, lines, 800, () => r));
  });

  it("prefers the quicker checkmate", () => {
    const g = new Chess("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1");
    const mates = linesFor(g, { a1a8: { mate: 1 }, a1a7: { mate: 6 } });
    expect(chanceOf(g, mates, 800, "a1a8")).toBeGreaterThan(
      chanceOf(g, mates, 800, "a1a7")
    );
  });

  it("has nothing to pick without the engine's scores", () => {
    expect(pickHumanMove(queenHangs, [], 800)).toBeUndefined();
  });
});
