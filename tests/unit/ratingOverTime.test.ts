import { describe, expect, it } from "vitest";
import {
  buildRecord,
  computeStats,
  playedAt,
  sortByPlayed,
  upsertRecord,
} from "@/lib/coachHistory";
import { currentRating, saveTypedRating } from "@/lib/coachLevel";
import { load } from "./fixtures";

// Hal's (Black's) game, played on `date`, rated `elo`, reviewed at `reviewedAt`.
const game = (date: string, elo: number, reviewedAt: number, time = "12:00:00") => {
  const { game, gameEval } = load("trapMate");
  game.setHeader("UTCDate", date);
  game.setHeader("UTCTime", time);
  game.setHeader("Date", date);
  game.setHeader("BlackElo", String(elo));
  game.setHeader("Site", `https://lichess.org/${date.replace(/\./g, "")}${elo}`);
  game.setHeader("TimeControl", "600+0");
  return { ...buildRecord(game, gameEval, "b"), id: `${date}-${elo}`, savedAt: reviewedAt };
};

describe("games in the order they were played", () => {
  it("reads when a game was played from its PGN", () => {
    expect(playedAt(game("2026.03.04", 1500, 0, "18:30:00"))).toBe(
      Date.UTC(2026, 2, 4, 18, 30, 0)
    );
  });

  it("an old game reviewed last doesn't become your latest rating", () => {
    const recent = game("2026.12.01", 1700, 1000);
    const old = game("2024.01.01", 1100, 2000); // reviewed later
    expect(sortByPlayed([recent, old]).map((r) => r.studentRating)).toEqual([1100, 1700]);
    expect(computeStats([recent, old])?.rating).toBe(1700);
  });
});

describe("a rating you typed", () => {
  it("holds until you review a game played after you typed it", () => {
    upsertRecord({ ...game("2024.01.01", 1500, 1), confirmed: true });
    saveTypedRating(1200, "chesscom-rapid");
    expect(currentRating()).toMatchObject({ rating: 1200, source: "typed" });

    const later = new Date(Date.now() + 86_400_000);
    const d = `${later.getUTCFullYear()}.${String(later.getUTCMonth() + 1).padStart(2, "0")}.${String(later.getUTCDate()).padStart(2, "0")}`;
    upsertRecord({ ...game(d, 1600, 2), confirmed: true });
    expect(currentRating()).toMatchObject({
      rating: 1600,
      pool: "lichess-rapid",
      source: "games",
    });
  });

  it("is forgotten when you clear it, so your games count again", () => {
    upsertRecord({ ...game("2024.01.01", 1500, 1), confirmed: true });
    saveTypedRating(900, "chesscom-rapid");
    expect(currentRating()?.rating).toBe(900);
    saveTypedRating(null, "chesscom-rapid");
    expect(localStorage.getItem("roadmap-rating")).toBeNull();
    expect(currentRating()).toMatchObject({ rating: 1500, source: "games" });
  });

  it("typed before dates were kept, counts as typed now", () => {
    localStorage.setItem("roadmap-rating", "1300");
    expect(currentRating()?.rating).toBe(1300);
    expect(Number(localStorage.getItem("roadmap-rating-at"))).toBeGreaterThan(0);
  });
});
