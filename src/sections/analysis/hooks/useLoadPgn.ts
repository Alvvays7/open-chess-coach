import { useSetAtom } from "jotai";
import { Chess } from "chess.js";
import { useChessActions } from "@/hooks/useChessActions";
import {
  boardAtom,
  boardOrientationAtom,
  gameAtom,
  gameEvalAtom,
} from "../states";

// Load a game into the analysis board. The analysis then starts on its own.
export const useLoadPgn = () => {
  const { setPgn } = useChessActions(gameAtom);
  const { resetToStartingPosition } = useChessActions(boardAtom);
  const setEval = useSetAtom(gameEvalAtom);
  const setOrientation = useSetAtom(boardOrientationAtom);

  return (game: Chess, whiteAtBottom = true) => {
    const pgn = game.pgn();
    resetToStartingPosition(pgn);
    setEval(undefined);
    setPgn(pgn);
    setOrientation(whiteAtBottom);
  };
};
