// "It brings a new piece into the game" is only true the first time out.
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { movesBefore, Puzzle } from "@/lib/practice";
import { point } from "@/lib/reviewVoice";

const history = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game.history({ verbose: true });
};
const say = (moves: string) => {
  const all = history(moves);
  return point(all[all.length - 1], true, undefined, all.slice(0, -1));
};
const NEW = "it brings a new piece into the game";

describe("a new piece in the game", () => {
  it("is a knight or bishop on its first move", () => {
    expect(say("a3 a6 Nf3")).toBe(NEW);
  });

  it("isn't one that was out and went home", () => {
    expect(say("Nf3 a6 Ng1 h6 Nf3")).not.toBe(NEW);
  });
});

describe("the moves before a puzzle", () => {
  const game = new Chess();
  "Nf3 a6 Ng1 h6".split(" ").forEach((m) => game.move(m));
  const puzzle = (fenBefore: string) =>
    ({
      pgn: `${game.pgn()} 3. h3`,
      error: { ply: 5, fenBefore },
    }) as unknown as Puzzle;

  it("are the game's, up to the puzzle", () => {
    expect(movesBefore(puzzle(game.fen())).map((m) => m.san)).toEqual([
      "Nf3",
      "a6",
      "Ng1",
      "h6",
    ]);
  });

  it("are left out when they lead somewhere else", () => {
    expect(movesBefore(puzzle(new Chess().fen()))).toEqual([]);
  });
});
