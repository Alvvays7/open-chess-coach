import { describe, expect, it } from "vitest";
import { buildRecord, computeStats } from "@/lib/coachHistory";
import { knownRating } from "@/lib/coachLevel";
import {
  convertRating,
  isUltraBullet,
  poolForGame,
  roadmapRating,
} from "@/lib/ratingScale";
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
    expect(poolForGame("https://lichess.org/abc", "600+0")).toBe(
      "lichess-rapid"
    );
    expect(poolForGame("https://lichess.org/abc", "180+2")).toBe(
      "lichess-blitz"
    );
    expect(poolForGame("https://lichess.org/abc", "1800+20")).toBe(
      "lichess-classical"
    );
    expect(poolForGame("https://lichess.org/abc", "60+0")).toBe(
      "lichess-bullet"
    );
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

  it("leaves UltraBullet out: it has its own rating, with nothing to compare", () => {
    expect(isUltraBullet("https://lichess.org/x", "15+0")).toBe(true);
    expect(isUltraBullet("https://lichess.org/x", "30+0")).toBe(false);
    expect(isUltraBullet("Chess.com", "15+0")).toBe(false);
    expect(
      roadmapRating(2300, "https://lichess.org/x", "15+0")
    ).toBeUndefined();

    const at = (tc: string, elo: string, date: string) => {
      const { game, gameEval } = load("trapMate");
      game.setHeader("Site", "https://lichess.org/abcdefgh");
      game.setHeader("TimeControl", tc);
      game.setHeader("BlackElo", elo);
      game.setHeader("UTCDate", date);
      return buildRecord(game, gameEval, "b");
    };
    // The newest game is UltraBullet: the rapid one before it counts.
    const stats = computeStats([
      { ...at("600+0", "1500", "2026.01.01"), id: "rapid" },
      { ...at("15+0", "2300", "2026.02.01"), id: "ultra" },
    ]);
    expect(stats?.rating).toBe(1500);
    expect(stats?.ratingPool).toBe("lichess-rapid");
    // Only UltraBullet: no rating at all.
    expect(
      computeStats([at("15+0", "2300", "2026.02.01")])?.rating
    ).toBeUndefined();
  });

  it("converts a typed rating by the site you picked", () => {
    localStorage.setItem("roadmap-rating", "1500");
    expect(knownRating()).toBe(1500);
    localStorage.setItem(
      "roadmap-rating-pool",
      JSON.stringify("lichess-rapid")
    );
    expect(knownRating()).toBeCloseTo(1100, -1);
  });
});
