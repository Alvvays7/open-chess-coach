import { describe, expect, it } from "vitest";
import { normalizePgn } from "@/lib/chess";
import { readGameInput } from "@/lib/gameInput";

const read = async (text: string) => {
  const r = await readGameInput(text);
  return "error" in r ? r.error : r.game.history().join(" ");
};

describe("reading a pasted game", () => {
  it("reads a plain move list", async () => {
    expect(await read("1. e4 e5 2. Nf3 Nc6")).toBe("e4 e5 Nf3 Nc6");
  });

  it("reads comments, side lines and clock times", async () => {
    expect(
      await read(
        "1. e4 {[%clk 0:05:00]} e5 2. Nf3 $1 (2. Qh5 Nc6) 2... Nc6 3. Bb5 a6?! {Morphy} *"
      )
    ).toBe("e4 e5 Nf3 Nc6 Bb5 a6");
  });

  it("reads '++' as checkmate", () => {
    expect(normalizePgn("1. f3 e5 2. g4 Qh4++")).toMatch(/Qh4#/);
  });

  it("names the illegal move", async () => {
    expect(await read("1. e4 e5 2. Ke3 Nc6")).toMatch(/Ke3 isn't a legal move/);
  });

  it("explains that a FEN is a position, not a game", async () => {
    expect(
      await read("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1")
    ).toMatch(/single position \(FEN\)/);
  });

  it("says when text isn't a chess game at all", async () => {
    expect(await read("Shopping list\nmilk\neggs")).toMatch(
      /doesn't look like a chess game/
    );
  });
});
