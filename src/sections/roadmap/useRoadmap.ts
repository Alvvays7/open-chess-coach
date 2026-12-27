// Where you are on the Roadmap: your rating, goal, ticked skills and recent
// games. All of it from this device.
import { ROADMAP, stageForRating } from "@/data/roadmap";
import {
  CoachError,
  CoachGameRecord,
  computeStats,
  HISTORY_EVENT,
  loadGoal,
  loadGoalPool,
  loadHistory,
  sortByPlayed,
} from "@/lib/coachHistory";
import { currentRating, saveTypedRating, validRating } from "@/lib/coachLevel";
import { duePuzzles, loadPuzzles } from "@/lib/practice";
import {
  convertRating,
  POOL_LABELS,
  RatingPool,
  ROADMAP_POOL,
} from "@/lib/ratingScale";
import { GOAL_WINDOW, MIN_GAMES, roadmapTalk } from "@/lib/roadmapVoice";
import { useEffect, useMemo, useState } from "react";

const DONE_KEY = "roadmap-done";

const loadDone = (): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(DONE_KEY) ?? "[]");
  } catch {
    return [];
  }
};

export type MyError = CoachError & { recordId: string; opponent: string };

export const useRoadmap = () => {
  const [ready, setReady] = useState(false); // saved data is read
  const [done, setDone] = useState<string[]>([]);
  const [rating, setRating] = useState("");
  const [pool, setPool] = useState<RatingPool>(ROADMAP_POOL);
  const [goalPool, setGoalPool] = useState<RatingPool>(ROADMAP_POOL);
  // The box shows your latest game's rating (not one you typed).
  const [fromGames, setFromGames] = useState(false);
  const [goal, setGoal] = useState<number | null>(null);
  const [records, setRecords] = useState<CoachGameRecord[]>([]);
  const [puzzles, setPuzzles] = useState({ total: 0, due: 0 });

  useEffect(() => {
    const refresh = () => {
      setRecords(loadHistory());
      const all = loadPuzzles();
      setPuzzles({ total: all.length, due: duePuzzles(all).length });
    };
    // Your typed rating, or your latest game's once you've played since;
    // your goal, and the site it's on.
    const loadAll = () => {
      refresh();
      setDone(loadDone());
      setGoal(loadGoal());
      const now = currentRating();
      setRating(now ? String(now.rating) : "");
      if (now) setPool(now.pool);
      setFromGames(now?.source === "games");
      setGoalPool(loadGoalPool() ?? now?.pool ?? ROADMAP_POOL);
    };
    loadAll();
    setReady(true);
    window.addEventListener(HISTORY_EVENT, refresh);
    // A game reviewed, a skill ticked or a rating typed in another tab.
    window.addEventListener("storage", loadAll);
    return () => {
      window.removeEventListener(HISTORY_EVENT, refresh);
      window.removeEventListener("storage", loadAll);
    };
  }, []);

  const stats = useMemo(() => computeStats(records), [records]);
  const goalStats = useMemo(
    () => computeStats(sortByPlayed(records).slice(-GOAL_WINDOW)),
    [records]
  );
  const errors: MyError[] = useMemo(
    () =>
      records
        .flatMap((r) =>
          (r.errors ?? []).map((e) => ({
            ...e,
            recordId: r.id,
            opponent: r.student === "w" ? r.black : r.white,
          }))
        )
        .sort((a, b) => b.winLoss - a.winLoss),
    [records]
  );

  // Only a believable rating counts (the same range that gets saved), on the
  // Roadmap's scale (Chess.com rapid).
  const typed = Number(rating);
  const scaled = validRating(typed) ? convertRating(typed, pool) : undefined;
  const known = scaled ?? stats?.roadmapRating;
  const stage = stageForRating(known ?? 400);
  const knowsStage = scaled !== undefined || !!stats;
  // Rated above the last stage: every stage is passed, none is "here".
  const beyondRating =
    known && known >= ROADMAP[ROADMAP.length - 1].to ? known : undefined;
  const current = knowsStage && !beyondRating ? stage : undefined;

  const typeRating = (v: string, p: RatingPool = pool) => {
    setRating(v);
    setPool(p);
    setFromGames(false);
    if (v.trim()) {
      if (validRating(Number(v))) saveTypedRating(Number(v), p);
      return;
    }
    // An empty box: forget the typed rating, so your games count again.
    saveTypedRating(null, p);
    const now = currentRating();
    if (now) {
      setRating(String(now.rating));
      setPool(now.pool);
      setFromGames(true);
    }
  };

  const toggleSkill = (id: string) => {
    const next = done.includes(id)
      ? done.filter((x) => x !== id)
      : [...done, id];
    setDone(next);
    window.localStorage.setItem(DONE_KEY, JSON.stringify(next));
  };

  return {
    ready,
    puzzles,
    rating: {
      value: rating,
      pool,
      known: scaled !== undefined,
      type: typeRating,
      note: [
        fromGames && "From your latest game.",
        scaled !== undefined &&
          pool !== ROADMAP_POOL &&
          `≈ ${scaled} on Chess.com rapid, the Roadmap's scale.`,
      ]
        .filter(Boolean)
        .join(" "),
    },
    goal: goal
      ? {
          label: `Goal ${goal}${goalPool !== ROADMAP_POOL ? ` (${POOL_LABELS[goalPool]})` : ""}`,
          // It may be on another site's scale: convert it before placing it.
          stage: stageForRating(convertRating(goal, goalPool) - 1),
        }
      : undefined,
    current,
    // How many stages, from the first, your rating is past.
    passed: beyondRating
      ? ROADMAP.length
      : current
        ? ROADMAP.indexOf(current)
        : 0,
    enoughGames: (goalStats?.games ?? 0) >= MIN_GAMES,
    goalStats,
    errors,
    done,
    toggleSkill,
    ...roadmapTalk({
      stage,
      knowsStage,
      stats: goalStats,
      skillsLeft: stage.skills.filter((s) => !done.includes(s.id)).length,
      beyondRating,
    }),
  };
};

export type Roadmap = ReturnType<typeof useRoadmap>;
