import {
  hello,
  loadRecentGames,
  nextThing,
  saveRecentGames,
} from "@/lib/greeting";
import { MyGame } from "@/lib/myAccounts";
import { describe, expect, it } from "vitest";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const game = (over: Partial<MyGame> = {}): MyGame => ({
  id: "g1",
  pgn: "1. e4 e5",
  source: "chesscom",
  mySide: "b",
  white: { name: "Ivy" },
  black: { name: "Gus" },
  result: "1-0",
  timestamp: now,
  ...over,
});

describe("hello", () => {
  const at = (hour: number) => new Date(2026, 5, 1, hour, 30);
  it("fits the time of day", () => {
    expect(hello("gus", at(2))).toBe("Hello, gus.");
    expect(hello("gus", at(5))).toBe("Good morning, gus.");
    expect(hello("gus", at(12))).toBe("Good afternoon, gus.");
    expect(hello("gus", at(23))).toBe("Good evening, gus.");
  });
  it("works without a name", () => {
    expect(hello(undefined, at(9))).toBe("Welcome back!");
  });
});

describe("the one next thing", () => {
  const text = (over?: Partial<MyGame>) =>
    nextThing({ pending: [game(over)] }).text;

  it("says who you played and how it went, from your side", () => {
    const ask = "Want to look at it together?";
    expect(text()).toBe(`You lost to Ivy today. ${ask}`);
    expect(text({ result: "0-1" })).toBe(`You beat Ivy today. ${ask}`);
    expect(text({ result: "1/2-1/2" })).toBe(`You drew with Ivy today. ${ask}`);
    expect(text({ result: "*" })).toBe(`You played Ivy today. ${ask}`);
    expect(text({ mySide: "w" })).toBe(`You beat Gus today. ${ask}`);
    expect(text({ timestamp: now - DAY })).toContain("Ivy yesterday.");
    expect(text({ timestamp: now - 5 * DAY })).toMatch(/Ivy on \w+ \d+\./);
    expect(text({ timestamp: undefined })).toBe(`You lost to Ivy. ${ask}`);
  });

  it("puts a new game first, then your game with him, then puzzles", () => {
    const all = { coachGame: { yourTurn: true }, puzzles: 4 };
    const old = game({ timestamp: now - 30 * DAY });
    const kind = (x: Parameters<typeof nextThing>[0]) => nextThing(x).button;
    expect(kind({ ...all, pending: [game()] })).toBe("Review the game");
    expect(kind({ ...all, pending: [old] })).toBe("Continue the game");
    expect(kind({ pending: [old], puzzles: 4 })).toBe("Practice");
    expect(kind({ pending: [old] })).toBe("Review the game");
    expect(kind({})).toBe("Play a game");
  });

  it("only says it's your move when it is", () => {
    expect(nextThing({ coachGame: { yourTurn: true } }).text).toContain(
      "your move"
    );
    expect(nextThing({ coachGame: { yourTurn: false } }).text).toBe(
      "Our game isn't finished yet."
    );
  });

  it("counts one puzzle as one", () => {
    expect(nextThing({ puzzles: 1 }).text).toContain("One of your mistakes");
    expect(nextThing({ puzzles: 2 }).text).toContain("Some of your mistakes");
  });
});

describe("your newest games, kept", () => {
  it("come back for the same usernames only", () => {
    expect(loadRecentGames({ chesscom: "gus" })).toEqual([]);
    saveRecentGames({ chesscom: "gus" }, [game()]);
    expect(loadRecentGames({ chesscom: "Gus" })).toHaveLength(1);
    expect(loadRecentGames({ chesscom: "moe" })).toEqual([]);
    expect(loadRecentGames({ lichess: "gus" })).toEqual([]);
  });
  it("stay few, and survive damage", () => {
    saveRecentGames({ chesscom: "gus" }, Array(30).fill(game()));
    expect(loadRecentGames({ chesscom: "gus" })).toHaveLength(10);
    localStorage.setItem("recent-games", "{oops");
    expect(loadRecentGames({ chesscom: "gus" })).toEqual([]);
  });
});
