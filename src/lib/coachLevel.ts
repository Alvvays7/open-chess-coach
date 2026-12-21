// How the coach talks to you. Up to 2000 it explains in plain words; from
// 2000 it talks to a strong player: shorter comments, the evaluation swing
// and the engine's line in notation, no jokes.
import { computeStats, loadHistory } from "@/lib/coachHistory";
import {
  convertRating,
  POOL_LABELS,
  RatingPool,
  ROADMAP_POOL,
} from "@/lib/ratingScale";

export type CoachLevel = "club" | "advanced";
export type CoachLevelSetting = "auto" | CoachLevel;

export const ADVANCED_FROM = 2000;
export const ROADMAP_RATING_KEY = "roadmap-rating";
// Which site and speed the typed rating is from, and when it was typed.
export const ROADMAP_POOL_KEY = "roadmap-rating-pool";
export const ROADMAP_RATING_AT_KEY = "roadmap-rating-at";
const LEVEL_KEY = "coach-level";
export const COACH_LEVEL_EVENT = "coach-level-changed";

const readJson = <T>(key: string): T | undefined => {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
};

export const loadLevelSetting = (): CoachLevelSetting => {
  const v = readJson<string>(LEVEL_KEY);
  return v === "club" || v === "advanced" ? v : "auto";
};

export const saveLevelSetting = (v: CoachLevelSetting) => {
  if (v === "auto") window.localStorage.removeItem(LEVEL_KEY);
  else window.localStorage.setItem(LEVEL_KEY, JSON.stringify(v));
  window.dispatchEvent(new Event(COACH_LEVEL_EVENT));
};

export const loadTypedPool = (): RatingPool => {
  const p = readJson<string>(ROADMAP_POOL_KEY);
  return p && p in POOL_LABELS ? (p as RatingPool) : ROADMAP_POOL;
};

export const validRating = (n: number) => n >= 100 && n <= 3500;

export interface CurrentRating {
  rating: number; // as the site shows it
  pool: RatingPool;
  source: "typed" | "games";
  roadmap: number; // on the Roadmap's scale (Chess.com rapid)
}

// The rating the app goes by: the one you typed on the Roadmap, until you
// review a game played after you typed it; then your latest game's.
export const currentRating = (): CurrentRating | undefined => {
  if (typeof window === "undefined") return undefined;
  const stats = computeStats(loadHistory());
  const typed = readJson<number>(ROADMAP_RATING_KEY);
  if (typeof typed === "number" && validRating(typed)) {
    let at = readJson<number>(ROADMAP_RATING_AT_KEY);
    if (typeof at !== "number") {
      // Typed before dates were kept: count it as typed now.
      at = Date.now();
      window.localStorage.setItem(ROADMAP_RATING_AT_KEY, JSON.stringify(at));
    }
    const newerGame = (stats?.ratingPlayedAt ?? -Infinity) > at;
    if (!newerGame) {
      const pool = loadTypedPool();
      return {
        rating: typed,
        pool,
        source: "typed",
        roadmap: convertRating(typed, pool),
      };
    }
  }
  if (stats?.rating && stats.ratingPool && stats.roadmapRating)
    return {
      rating: stats.rating,
      pool: stats.ratingPool,
      source: "games",
      roadmap: stats.roadmapRating,
    };
  return undefined;
};

// Saves a rating you typed (now), or forgets it so your games count again.
export const saveTypedRating = (rating: number | null, pool: RatingPool) => {
  if (rating === null || !validRating(rating)) {
    for (const k of [
      ROADMAP_RATING_KEY,
      ROADMAP_POOL_KEY,
      ROADMAP_RATING_AT_KEY,
    ])
      window.localStorage.removeItem(k);
  } else {
    window.localStorage.setItem(ROADMAP_RATING_KEY, JSON.stringify(rating));
    window.localStorage.setItem(ROADMAP_POOL_KEY, JSON.stringify(pool));
    window.localStorage.setItem(
      ROADMAP_RATING_AT_KEY,
      JSON.stringify(Date.now())
    );
  }
  window.dispatchEvent(new Event(COACH_LEVEL_EVENT));
};

// Your rating on the Roadmap's scale (Chess.com rapid), if the app knows it.
export const knownRating = (): number | undefined => currentRating()?.roadmap;

export const levelForRating = (rating?: number): CoachLevel =>
  rating !== undefined && rating >= ADVANCED_FROM ? "advanced" : "club";

// The level to use: your choice in Settings, else your rating (this game's
// rating for your side first, since it's the most recent).
export const coachLevel = (gameRating?: number): CoachLevel => {
  const setting = loadLevelSetting();
  if (setting !== "auto") return setting;
  return levelForRating(gameRating ?? knownRating());
};

// For strong players: the depth the review suggests, and the key that
// remembers you closed that suggestion.
export const DEEP_DEPTH = 22;
const DEEP_TIP_KEY = "deep-analysis-tip-closed";
export const deepTipClosed = () =>
  typeof window !== "undefined" && !!readJson<boolean>(DEEP_TIP_KEY);
export const closeDeepTip = () =>
  window.localStorage.setItem(DEEP_TIP_KEY, "true");
