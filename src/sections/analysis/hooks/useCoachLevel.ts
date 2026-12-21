import { HISTORY_EVENT } from "@/lib/coachHistory";
import { COACH_LEVEL_EVENT, CoachLevel, coachLevel } from "@/lib/coachLevel";
import { roadmapRating } from "@/lib/ratingScale";
import { useAtomValue } from "jotai";
import { useEffect, useMemo, useState } from "react";
import { gameAtom } from "../states";
import { useStudentInfo } from "./useStudentSide";

// The coach's level for this review: your Settings choice, else your rating
// (this game's rating for your side, then the rating the app knows).
export const useCoachLevel = (): CoachLevel => {
  const game = useAtomValue(gameAtom);
  const { side, watching } = useStudentInfo();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener(COACH_LEVEL_EVENT, bump);
    window.addEventListener(HISTORY_EVENT, bump);
    return () => {
      window.removeEventListener(COACH_LEVEL_EVENT, bump);
      window.removeEventListener(HISTORY_EVENT, bump);
    };
  }, []);

  return useMemo(() => {
    const h = game.getHeaders();
    const raw = watching
      ? undefined
      : Number(side === "w" ? h.WhiteElo : h.BlackElo) || undefined;
    // On the Roadmap's scale: a Lichess 2000 is not a Chess.com 2000.
    return coachLevel(raw && roadmapRating(raw, h.Site, h.TimeControl));
    // tick: re-read after a settings or stats change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, side, watching, tick]);
};
