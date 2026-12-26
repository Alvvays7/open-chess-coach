import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { moveBefore, Puzzle } from "@/lib/practice";
import { CoachError } from "@/lib/coachHistory";

const PGN = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5";
// The student's mistake is 4. Nxe5 (ply 7): the position before it is after 3... Nd4.
const fenAfter = (moves: string[]) => {
  const g = new Chess();
  moves.forEach((m) => g.move(m));
  return g.fen();
};
const puzzle = (over: Partial<CoachError> = {}, pgn = PGN) =>
  ({
    id: "g:7",
    recordId: "g",
    opponent: "Hal",
    pgn,
    error: {
      ply: 7,
      label: "4. Nxe5",
      san: "Nxe5",
      fenBefore: fenAfter(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4"]),
      color: "w",
      phase: "opening",
      goodMoves: ["f3d4"],
      tags: [],
      winLoss: 20,
      ...over,
    },
  }) as Puzzle;

describe("moveBefore", () => {
  it("finds the opponent's move that led to the puzzle", () => {
    const m = moveBefore(puzzle());
    expect(m?.san).toBe("Nd4");
    expect([m?.from, m?.to]).toEqual(["c6", "d4"]);
  });

  it("gives nothing without the game, on the first move, or if it doesn't match", () => {
    expect(moveBefore({ ...puzzle(), pgn: undefined })).toBeUndefined();
    expect(moveBefore(puzzle({ ply: 1 }))).toBeUndefined();
    expect(moveBefore(puzzle({ ply: 5 }))).toBeUndefined();
    expect(moveBefore(puzzle({}, "not a game"))).toBeUndefined();
  });
});
