import { MoveClassification } from "@/types/enums";
import { useAtomValue } from "jotai";
import { useMemo } from "react";
import { gameAtom, gameEvalAtom } from "../states";
import { useStudentSide } from "./useStudentSide";

const KEY_CLASSES = [
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];

// The student's key moments: brilliant moves and big errors, as move numbers
// counted from the start of the game.
export const useKeyMoments = () => {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const student = useStudentSide();

  return useMemo(() => {
    if (!gameEval) return [];
    return game
      .history({ verbose: true })
      .map((m, i) => ({ color: m.color, ply: i + 1 }))
      .filter(
        ({ color, ply }) =>
          color === student &&
          KEY_CLASSES.includes(
            gameEval.positions[ply]?.moveClassification as MoveClassification
          )
      )
      .map(({ ply }) => ply);
  }, [gameEval, game, student]);
};
