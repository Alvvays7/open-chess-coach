import { describe, expect, it } from "vitest";
import { getGameFromPgn } from "@/lib/chess";

const result = (pgn: string) => getGameFromPgn(pgn).getHeaders().Result;

describe('a game that says "*"', () => {
  it("ending in checkmate gets the winner", () => {
    expect(result('[Result "*"]\n\n1. f3 e5 2. g4 Qh4# *')).toBe("0-1");
    expect(result("1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#")).toBe("1-0");
  });

  it("ending in stalemate is a draw", () => {
    expect(
      result('[SetUp "1"]\n[FEN "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"]\n[Result "*"]\n\n1. Kh6 *')
    ).toBe("1/2-1/2");
  });

  it("that isn't over stays unfinished", () => {
    expect(result('[Result "*"]\n\n1. e4 e5 *')).toBe("*");
  });

  it("keeps a result the PGN gives (a resignation, say)", () => {
    expect(result('[Result "1-0"]\n\n1. e4 e5 1-0')).toBe("1-0");
  });
});
