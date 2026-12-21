import { describe, expect, it } from "vitest";
import { buildRecord, computeStats } from "@/lib/coachHistory";
import { knownRating } from "@/lib/coachLevel";
import { convertRating, poolForGame } from "@/lib/ratingScale";
import { load } from "./fixtures";

describe("rating conversion", () => {
  it("puts a Lichess rating on the Roadmap's Chess.com rapid scale", () => {
    expect(convertRating(1500, "lichess-rapid")).toBeCloseTo(1100, -1);
    expect(convertRating(2165, "lichess-rapid")).toBe(1995);
    expect(convertRating(1425, "lichess-blitz")).toBe(1255);
    expect(convertRating(1000, "chesscom-blitz")).toBe(1255);
    expect(convertRating(1234, "chesscom-rapid")).toBe(1234);
  });

  it("stays sensible past the ends of the table", () => {
    expect(convertRating(1000, "lichess-rapid")).toBeGreaterThanOrEqual(100);
    expect(convertRating(1000, "lichess-rapid")).toBeLessThan(815);
    expect(convertRating(400, "lichess-bullet")).toBe(100);
  });

  it("tells a game's site and speed from its headers", () => {
    expect(poolForGame("https://lichess.org/abc", "600+0")).toBe("lichess-rapid");
    expect(poolForGame("https://lichess.org/abc", "180+2")).toBe("lichess-blitz");
    expect(poolForGame("https://lichess.org/abc", "1800+20")).toBe("lichess-classical");
    expect(poolForGame("https://lichess.org/abc", "60+0")).toBe("lichess-bullet");
    expect(poolForGame("Chess.com", "300")).toBe("chesscom-blitz");
    expect(poolForGame("Chess.com", "600")).toBe("chesscom-rapid");
    expect(poolForGame("Chess.com", "1/86400")).toBe("chesscom-rapid");
    expect(poolForGame(undefined, undefined)).toBe("chesscom-rapid");
  });
});

describe("Roadmap placement", () => {
  it("places a Lichess player by the converted rating", () => {
    const { game, gameEval } = load("trapMate");
    game.setHeader("Site", "https://lichess.org/abcdefgh");
    game.setHeader("TimeControl", "600+0");
    game.setHeader("BlackElo", "1500");
    const stats = computeStats([buildRecord(game, gameEval, "b")]);
    expect(stats?.rating).toBe(1500);
    expect(stats?.ratingPool).toBe("lichess-rapid");
    expect(stats?.roadmapRating).toBeCloseTo(1100, -1);
  });

  it("converts a typed rating by the site you picked", () => {
    localStorage.setItem("roadmap-rating", "1500");
    expect(knownRating()).toBe(1500);
    localStorage.setItem("roadmap-rating-pool", JSON.stringify("lichess-rapid"));
    expect(knownRating()).toBeCloseTo(1100, -1);
  });
});
