import {
  buildRecord,
  findRecord,
  getGameId,
  isExcluded,
  loadHistory,
} from "@/lib/coachHistory";
import { Commentary } from "@/lib/commentary";
import {
  leftOutSlips,
  noteSaid,
  recallForReview,
  ReviewMemories,
} from "@/lib/memory";
import { isCoachGame } from "@/lib/playCoach";
import { useAtomValue } from "jotai";
import { useEffect, useMemo } from "react";
import { gameAtom, gameEvalAtom } from "../states";
import { useStudentInfo } from "./useStudentSide";

const NOTHING: ReviewMemories = {};

// What this game reminds the coach of, from your earlier games: at most one
// thing in his summary, and one at a mistake.
export const useMemories = (
  comments: (Commentary | undefined)[]
): ReviewMemories => {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const { side, watching } = useStudentInfo();

  const found = useMemo(() => {
    if (!gameEval || watching || !comments.length || isCoachGame(game)) return;
    if (gameEval.positions.length !== game.history().length + 1) return;
    const id = getGameId(game);
    if (isExcluded(id) && !findRecord(id)) return;
    try {
      const record = buildRecord(game, gameEval, side);
      const memories = recallForReview({
        record,
        history: loadHistory(),
        smallSlips: leftOutSlips(game, gameEval, record),
        commentAt: (ply) => comments[ply - 1]?.text,
      });
      return { id, memories };
    } catch (e) {
      console.error("Could not look back at earlier games", e);
      return;
    }
  }, [game, gameEval, side, watching, comments]);

  useEffect(() => {
    if (found) noteSaid(found.id, found.memories);
  }, [found]);

  return found?.memories ?? NOTHING;
};
