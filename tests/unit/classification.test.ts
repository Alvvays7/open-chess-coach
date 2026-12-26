import { describe, expect, it } from "vitest";
import { MoveClassification as C } from "@/types/enums";
import { Chess } from "chess.js";
import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { load } from "./fixtures";

describe("move ratings", () => {
  it("doesn't call knights shuffled back to the start 'book'", () => {
    const { ratings } = load("repetition");
    expect(ratings.slice(0, 2)).toEqual([C.Opening, C.Opening]);
    // 3. Nf3 Nf6 repeat the first two moves: judged like any other move.
    expect(ratings[4]).not.toBe(C.Opening);
    expect(ratings[5]).not.toBe(C.Opening);
  });

  it("the move that ends the game by repetition isn't a big mistake", () => {
    const { ratings } = load("repetition");
    expect([C.Mistake, C.Blunder]).not.toContain(ratings.at(-1));
  });

  it("keeps book moves after a gap in the openings list (Ruy Lopez)", () => {
    const { ratings } = load("ruyLopez");
    // 4. Ba4 isn't a named position, but 5. O-O Be7 are.
    expect(ratings.slice(0, 6).every((r) => r === C.Opening)).toBe(true);
    expect(ratings[8]).toBe(C.Opening); // 5. O-O
    expect(ratings[9]).toBe(C.Opening); // 5... Be7
  });

  it("doesn't let an opening's name hide a blunder", () => {
    // 3. Nxe5 is the Irish Gambit: it just loses a knight.
    const rate = (san: string, cp: number) => {
      const game = new Chess();
      ["e4", "e5", "Nf3", "Nc6"].forEach((m) => game.move(m));
      const before = game.fen();
      const uci = game.move(san).lan;
      const at = (score: number, pv: string[]) => ({
        lines: [pv, ["a2a3"]].map((moves, i) => ({
          pv: moves,
          cp: score,
          depth: 16,
          multiPv: i + 1,
        })),
      });
      return getMovesClassification(
        [at(30, ["f1b5"]), at(cp, ["c6e5"])],
        [uci],
        [before, game.fen()]
      )[1];
    };
    expect(rate("Nxe5", -300).moveClassification).toBe(C.Blunder);
    expect(rate("Nxe5", -300).opening).toMatch(/Irish Gambit/);
    expect(rate("Bb5", 30).moveClassification).toBe(C.Opening);
  });

  it("finds White's losing mistake in the trap game", () => {
    const { ratings } = load("trapMate");
    // 5. Nxf7 (ply 9) lets Black win.
    expect([C.Mistake, C.Blunder]).toContain(ratings[8]);
    // The mating move is never a mistake.
    expect([C.Mistake, C.Blunder, C.Inaccuracy]).not.toContain(ratings.at(-1));
  });

  it("calls a stalemate that throws away a mate a blunder", () => {
    const { ratings } = load("stalemate");
    expect(ratings[0]).toBe(C.Blunder);
  });
});
