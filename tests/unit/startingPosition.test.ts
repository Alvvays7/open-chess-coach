import { describe, expect, it } from "vitest";
import { startingPosition } from "@/sections/play/gameSettings/gameSettingsDialog";

describe("the position to start a game from", () => {
  it("takes a FEN, a PGN with or without headers, or nothing", () => {
    expect(startingPosition("")).toBeUndefined();
    expect(startingPosition("8/8/8/4k3/8/8/4P3/4K3 w - - 0 1")).toBe(
      "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"
    );
    expect(startingPosition("1. e4 e5 2. Nf3")).toMatch(
      /^rnbqkbnr\/pppp1ppp\/8\/4p3\/4P3\/5N2/
    );
    expect(startingPosition('[Event "x"]\n\n1. d4 *')).toMatch(/ b KQkq /);
  });

  it("says plainly when it can't read it", () => {
    expect(() => startingPosition("not a real position")).toThrow(
      /isn't a position the app can read/
    );
  });
});
