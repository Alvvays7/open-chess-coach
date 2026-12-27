// Everything the Coach page knows: your games, your puzzles, your rating and
// your goal. All of it from this device.
import { CurrentRating, currentRating } from "@/lib/coachLevel";
import {
  CoachGameRecord,
  computeStats,
  fillMissingDepths,
  HISTORY_EVENT,
  loadGoal,
  loadGoalPool,
  loadHistory,
  saveGoal,
} from "@/lib/coachHistory";
import { loadAnyEval } from "@/lib/evalCache";
import { loadPuzzles, Puzzle } from "@/lib/practice";
import { convertRating, RatingPool, ROADMAP_POOL } from "@/lib/ratingScale";
import { useEffect, useMemo, useRef, useState } from "react";

export const useCoach = () => {
  // null until localStorage is read
  const [records, setRecords] = useState<CoachGameRecord[] | null>(null);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  // The rating the app knows (your latest game's, or the one you typed on
  // the Roadmap), until you type your own in the box.
  const [known, setKnown] = useState<CurrentRating | null>(null);
  const typedOwn = useRef(false);
  const [typedRating, setTypedRating] = useState("");
  const [goal, setGoal] = useState("");
  // The site and speed both ratings are on (the goal's).
  const [pool, setPool] = useState<RatingPool>(ROADMAP_POOL);

  useEffect(() => {
    const refresh = () => {
      setRecords(loadHistory());
      setPuzzles(loadPuzzles());
      if (!typedOwn.current) setKnown(currentRating() ?? null);
    };
    refresh();
    setGoal(String(loadGoal() ?? ""));
    setPool(loadGoalPool() ?? currentRating()?.pool ?? ROADMAP_POOL);
    window.addEventListener(HISTORY_EVENT, refresh);
    window.addEventListener("storage", refresh);
    // Older games learn how deep their mistakes were, from their saved
    // analysis (this refreshes the page through HISTORY_EVENT).
    void fillMissingDepths(loadAnyEval);
    return () => {
      window.removeEventListener(HISTORY_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const stats = useMemo(() => computeStats(records ?? []), [records]);

  return {
    records,
    puzzles,
    stats,
    level: {
      // Shown on the goal's site, so the two boxes compare like for like.
      rating: known
        ? String(
            known.pool === pool
              ? known.rating
              : convertRating(known.rating, known.pool, pool)
          )
        : typedRating,
      convertedFrom: known && known.pool !== pool ? known : undefined,
      goal,
      pool,
      typeRating: (v: string) => {
        typedOwn.current = true;
        setKnown(null);
        setTypedRating(v);
      },
      typeGoal: (v: string, p: RatingPool = pool) => {
        setGoal(v);
        setPool(p);
        const n = Number(v);
        if (n >= 100 && n <= 3500) saveGoal(n, p);
      },
    },
  };
};

export type Level = ReturnType<typeof useCoach>["level"];
