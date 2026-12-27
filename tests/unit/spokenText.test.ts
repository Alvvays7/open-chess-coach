import { describe, expect, it } from "vitest";
import { reviewGame } from "@/lib/commentary";
import { spokenText } from "@/lib/spokenText";
import { FixtureName, load } from "./fixtures";

describe("the coach's words out loud", () => {
  it.each([
    ["Nxc3", "knight takes c3"],
    ["Nf3", "knight to f3"],
    ["Nbd2", "knight b to d2"],
    ["R1xe2", "rook 1 takes e2"],
    ["Qh4xe1", "queen h4 takes e1"],
    ["e4", "e4"],
    ["exd5", "e takes d5"],
    ["O-O", "castles kingside"],
    ["O-O-O+", "castles queenside check"],
    ["Bb5+", "bishop to b5 check"],
    ["Qxf7#", "queen takes f7 checkmate"],
    ["e8=Q", "e8, promoting to a queen"],
    ["gxh8=N+", "g takes h8, promoting to a knight check"],
  ])("says %s as %s", (move, spoken) => {
    expect(spokenText(move)).toBe(spoken);
  });

  it.each([
    [
      "It turned with 5. Nxf7. Bxf7+ was the move there.",
      "It turned with move 5, knight takes f7. bishop takes f7 check was the move there.",
    ],
    [
      "Best line: 3... Qe7 4. Qd1 Qh4 5. Nc3.",
      "Best line: move 3, queen to e7, move 4, queen to d1, queen to h4, move 5, knight to c3.",
    ],
    ["Eval +0.26 → -M1.", "Eval plus 0.26 to mate in 1 for Black."],
    ["Qb8+ is brilliant !!", "queen to b8 check is brilliant!"],
    // A small "a4" is read as "uh four".
    ["The bishop is safer on a4.", "The bishop is safer on A4."],
    ["Bxa4", "bishop takes A4"],
  ])("reads “%s” like a person", (text, spoken) => {
    expect(spokenText(text)).toBe(spoken);
  });

  it.each([
    "Careful! I can take your knight on f6.",
    "A draw by repetition, with 76% accuracy.",
    "You got 3 of 5 on the first try. The next one comes back in 2 days.",
    "Take the pawn on e4 with a knight, a bishop or a rook.",
    "",
  ])("leaves plain words alone: “%s”", (text) => {
    expect(spokenText(text)).toBe(text);
  });

  it("leaves no chess notation in whole games", () => {
    const games: FixtureName[] = ["trapMate", "stalemate", "ruyLopez"];
    for (const name of games) {
      const { moves, gameEval } = load(name);
      reviewGame({
        moves,
        positions: gameEval.positions,
        student: "w",
        level: "advanced",
      }).forEach((c) =>
        expect(spokenText(c?.text ?? "")).not.toMatch(
          /[KQRBN]?[a-h]?x[a-h][1-8]|[KQRBN][a-h][1-8]|O-O|[=#→]|[+-][M\d]/
        )
      );
    }
  });
});
