import { peekAtMatch, unfinishedMatch } from "@/sections/playCoach/states";
import { describe, expect, it } from "vitest";

const save = (match: object, moves: string[]) =>
  localStorage.setItem(
    "coach-game",
    JSON.stringify({
      match: {
        you: "w",
        elo: 800,
        talk: { mood: "happy", text: "Hi" },
        ...match,
      },
      moves,
    })
  );

describe("the saved game against the coach", () => {
  it("still opens when it was saved before Play from here, as in an older backup", () => {
    save({}, ["e4", "e5"]);
    expect(unfinishedMatch()?.game.history()).toEqual(["e4", "e5"]);
  });

  it("opens from the position it started at", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40";
    save(
      { from: { fen, intro: "Hi", pgn: "", board: "", whiteAtBottom: true } },
      ["Kd7", "e4"]
    );
    expect(unfinishedMatch()?.game.fen()).toMatch(
      /^8\/3k4\/8\/8\/4P3\/.* b - .* 41$/
    );
  });

  it("is nothing to go back to before a move or after the end", () => {
    save({}, []);
    expect(unfinishedMatch()).toBeUndefined();
    save({ over: true }, ["e4"]);
    expect(peekAtMatch()).toBeDefined();
    expect(unfinishedMatch()).toBeUndefined();
  });
});
