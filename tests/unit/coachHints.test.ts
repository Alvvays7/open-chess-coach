import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { hintAnswer, hintIdea } from "@/lib/coachHints";
import { playUci } from "@/lib/commentary";

const idea = (moves: string, best: string, mate?: number) => {
  const game = new Chess();
  if (moves) moves.split(" ").forEach((m) => game.move(m));
  const line = { pv: [best], depth: 16, multiPv: 1 };
  return hintIdea(game, mate ? { ...line, mate } : { ...line, cp: 30 });
};

describe("the coach's hints", () => {
  it.each([
    ["e4 e5 Bc4 Nc6 Qh5 Nf6", "h5f7", 1, /checkmate me right now/],
    ["e4 e5 Nf3 Nc6 Bc4 Bc5", "e1g1", undefined, /king in the middle/],
    ["e4 d5", "e4d5", undefined, /trade/],
    ["e4 e5 Nf3 h6", "f3e5", undefined, /left something/],
    ["e4 a6 Bc4 b5", "c4b3", undefined, /attacking one of your pieces/],
    ["e4 e5 Nf3 Nc6", "f1b5", undefined, /still at home/],
    ["", "e2e4", undefined, /pawn help you in the center/],
    ["e4 e5 a3 Qh4 a4 Qxf2+", "e1f2", undefined, /You're in check/],
  ])("gives an idea, not the move: %s", (moves, best, mate, expected) => {
    const text = idea(moves, best, mate);
    expect(text).toMatch(expected);
    expect(text).not.toMatch(/[a-h][1-8]/);
  });

  it("then names the piece, then the move", () => {
    const game = new Chess();
    const hint = { fen: game.fen(), uci: "g1f3" };
    expect(hintAnswer({ ...hint, step: 1 })).toBeUndefined();
    expect(hintAnswer({ ...hint, step: 2 })).toBe("Look at your knight on g1.");
    expect(hintAnswer({ ...hint, step: 3 })).toBe("I'd play Nf3.");
  });

  it("has nothing to say without a legal best move", () => {
    expect(playUci(new Chess().fen(), "e2e5")).toBeUndefined();
    expect(idea("", "e2e5")).toBeUndefined();
  });
});
