import { describe, expect, it } from "vitest";
import {
  buildGameStory,
  buildWatchedStory,
  neutralOutcome,
} from "@/lib/gameStory";
import { load } from "./fixtures";

const story = (name: Parameters<typeof load>[0], side: "w" | "b") => {
  const { game, gameEval } = load(name);
  const s = buildGameStory(game, gameEval, side);
  return `${s.title} ${s.lines.join(" ")}`;
};

describe("game summary, from your side", () => {
  it("knows who won a checkmate, from both sides", () => {
    expect(story("trapMate", "b")).toMatch(/You won/);
    expect(story("trapMate", "w")).toMatch(/You lost/);
  });

  it("says you resigned, and that it was the opponent's resignation", () => {
    expect(story("trapResign", "w")).toMatch(/You resigned/);
    expect(story("trapResign", "b")).toMatch(/opponent resigned/);
  });

  it("says you were winning when the clock ran out", () => {
    expect(story("winningButFlagged", "b")).toMatch(
      /You lost on time.*You were winning when the clock ran out/
    );
    expect(story("winningButFlagged", "w")).toMatch(/You won on time/);
  });

  it("names a draw by repetition", () => {
    expect(story("repetition", "w")).toMatch(/A draw by repetition/);
  });

  // The same position came up three times, but nobody claimed the draw.
  it("believes a recorded win over a repetition", () => {
    const { game, gameEval } = load("repetition");
    game.setHeader("Result", "1-0");
    game.setHeader("Termination", "Hal won on time");
    const lines = (side: "w" | "b") =>
      buildGameStory(game, gameEval, side).lines.join(" ");
    expect(lines("w")).toMatch(/You won on time/);
    expect(lines("b")).toMatch(/You lost on time/);
    expect(lines("w") + lines("b")).not.toMatch(/draw by repetition/);
    expect(neutralOutcome(game)).toMatch(/ won on time\.$/);
  });

  it("explains a stalemate that threw away the win", () => {
    expect(story("stalemate", "w")).toMatch(
      /stalemate.*You were winning, but your last move left/i
    );
  });
});

describe("game summary when your side isn't known", () => {
  it("talks about both players, never 'you won' or 'you lost'", () => {
    const { game, gameEval } = load("trapMate");
    const s = buildWatchedStory(game, gameEval);
    const text = s.lines.join(" ");
    expect(text).toMatch(/Hal won by checkmate/);
    // The accuracy cards show both numbers; the coach doesn't repeat them.
    expect(text).not.toMatch(/Accuracy:/);
    expect(text).not.toMatch(/You (won|lost)/);
    expect(text).toMatch(/Did you play this game\?/);
  });
});

describe("how the game ended, in neutral words", () => {
  it.each([
    ["trapMate", "Hal won by checkmate."],
    ["trapResign", "Hal won: Gus resigned."],
    ["winningButFlagged", "Gus won on time."],
    ["repetition", "A draw by repetition."],
    ["stalemate", "It ended in stalemate."],
    ["scholarsMate", "Eve won by checkmate."],
  ] as const)("%s", (name, text) => {
    expect(neutralOutcome(load(name).game)).toBe(text);
  });
});
