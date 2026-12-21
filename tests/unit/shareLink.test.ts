import { describe, expect, it } from "vitest";
import { getGameFromPgn } from "@/lib/chess";
import { decodeGame, encodeGame } from "@/lib/shareLink";
import { load } from "./fixtures";

describe("share links", () => {
  it("round-trips a game: same moves and players", async () => {
    const { game } = load("trapMate");
    const back = getGameFromPgn(await decodeGame(await encodeGame(game)));
    expect(back.history()).toEqual(game.history());
    expect(back.getHeaders().White).toBe("Gus");
    expect(back.getHeaders().Black).toBe("Hal");
  });

  it("round-trips a game from a set-up position", async () => {
    const { game } = load("stalemate");
    const back = getGameFromPgn(await decodeGame(await encodeGame(game)));
    expect(back.fen()).toBe(game.fen());
  });

  it("rejects a damaged link", async () => {
    await expect(decodeGame("zAAAA")).rejects.toThrow();
  });
});
