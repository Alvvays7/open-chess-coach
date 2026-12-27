import {
  buildRecord,
  findRecord,
  getGameId,
  isExcluded,
  mySideIn,
  upsertRecord,
} from "@/lib/coachHistory";
import { useAtomValue, useSetAtom } from "jotai";
import { useEffect } from "react";
import { gameAtom, gameEvalAtom, notCountedAtom } from "../states";

// Keeps the Coach page up to date, but only with the student's own games:
// a game counts if they marked it as theirs before, or if one of the players
// uses a name they said is theirs. Everything else stays out of their stats.
export const useRecordCoachStats = () => {
  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const setNotCounted = useSetAtom(notCountedAtom);

  useEffect(() => {
    if (!gameEval || game.history().length < 2) return;
    if (gameEval.positions.length !== game.history().length + 1) return;
    const id = getGameId(game);
    // A game you said not to count stays out.
    if (isExcluded(id) && !findRecord(id)) return;
    const side = findRecord(id)?.student ?? mySideIn(game);
    if (!side) return;
    try {
      upsertRecord(buildRecord(game, gameEval, side));
      setNotCounted("");
    } catch (e) {
      console.error("Could not save coach stats", e);
      setNotCounted(id);
    }
    // Only when a new evaluation arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameEval]);
};
