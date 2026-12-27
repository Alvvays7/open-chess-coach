import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeSaved, playersOf, sortSaved } from "@/lib/savedGames";
import { Game } from "@/types/game";

const game = (id: number, more: Partial<Game> = {}): Game => ({
  id,
  pgn: "1. e4 e5",
  date: "2024.03.05",
  white: { name: "Gus", rating: 1180 },
  black: { name: "Hal", rating: 1150 },
  result: "1-0",
  ...more,
});

beforeEach(() =>
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => (k === "coach-my-names" ? '["gus"]' : null),
    },
  })
);
afterEach(() => vi.unstubAllGlobals());

describe("a saved game in the list", () => {
  it("is about your opponent when you played it", () => {
    expect(describeSaved(game(1))).toEqual({
      title: "vs Hal",
      rating: 1150,
      result: "win",
      details: "Mar 5, 2024",
    });
    const asBlack = game(1, { white: { name: "Ann" }, black: { name: "You" } });
    expect(describeSaved(asBlack)).toMatchObject({
      title: "vs Ann",
      result: "loss",
    });
  });

  it("names both players and the winner when you didn't", () => {
    const theirs = game(1, { white: { name: "Ann" }, black: { name: "Bob" } });
    expect(describeSaved(theirs)).toEqual({
      title: "Ann vs Bob",
      rating: undefined,
      result: undefined,
      details: "White won · Mar 5, 2024",
    });
  });

  it("copes with games that have no names, date or result", () => {
    const bare = game(1, {
      white: { name: "?" },
      black: { name: "?" },
      date: undefined,
      result: "*",
    });
    expect(playersOf(bare)).toBe("White vs Black");
    expect(describeSaved(bare).details).toBe("");
  });
});

describe("sorting saved games", () => {
  const list = [
    game(1, { date: "2024.01.01", black: { name: "Zed" } }),
    game(2, { date: "2024.02.01", black: { name: "amy" }, eval: {} as never }),
    game(3, { date: undefined }),
    game(4, { date: "2024.02.01" }),
  ];
  const ids = (by: Parameters<typeof sortSaved>[1]) =>
    sortSaved(list, by).map((g) => g.id);

  it("by day, by player and by what's left to review", () => {
    expect(ids("newest")).toEqual([4, 2, 1, 3]);
    expect(ids("oldest")).toEqual([3, 1, 2, 4]);
    expect(ids("players")).toEqual([2, 4, 3, 1]);
    expect(ids("unreviewed")).toEqual([4, 1, 3, 2]);
  });
});
