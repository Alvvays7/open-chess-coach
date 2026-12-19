import { buildRecord, upsertRecord } from "@/lib/coachHistory";
import { useAtomValue } from "jotai";
import { useEffect, useRef } from "react";
import { boardOrientationAtom, gameAtom, gameEvalAtom } from "../states";

// Saves a summary of each analyzed game to this device for the Coach page.
// The student's side is the side the board was shown from when the analysis finished
// (Chesskit orients the board to your side when you load games by username).
export const useRecordCoachStats = () => {
  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const orientation = useAtomValue(boardOrientationAtom);
  const orientationRef = useRef(orientation);
  orientationRef.current = orientation;

  useEffect(() => {
    if (!gameEval || game.history().length < 2) return;
    if (gameEval.positions.length !== game.history().length + 1) return;
    try {
      upsertRecord(
        buildRecord(game, gameEval, orientationRef.current ? "w" : "b")
      );
    } catch (e) {
      console.error("Could not save coach stats", e);
    }
    // Only when a new evaluation arrives, not when the board is flipped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameEval]);
};
