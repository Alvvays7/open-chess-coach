// How the coach talks to you. Up to 2000 it explains in plain words; from
// 2000 it talks to a strong player: shorter comments, the evaluation swing
// and the engine's line in notation, no jokes.
import { computeStats, loadHistory } from "@/lib/coachHistory";

export type CoachLevel = "club" | "advanced";
export type CoachLevelSetting = "auto" | CoachLevel;

export const ADVANCED_FROM = 2000;
export const ROADMAP_RATING_KEY = "roadmap-rating";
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

// Your rating as far as the app knows: the one you typed on the Roadmap,
// else the rating in your most recent counted game.
export const knownRating = (): number | undefined => {
  const typed = readJson<number>(ROADMAP_RATING_KEY);
  if (typeof typed === "number" && typed >= 100 && typed <= 3500) return typed;
  return computeStats(loadHistory())?.rating;
};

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
