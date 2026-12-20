import { useAtomValue } from "jotai";
import {
  boardAtom,
  boardOrientationAtom,
  coachArrowsAtom,
  currentPositionAtom,
  gameAtom,
  showBestMoveArrowAtom,
  showPlayerMoveIconAtom,
} from "../states";
import { useMemo } from "react";
import { useScreenSize } from "@/hooks/useScreenSize";
import { Color } from "@/types/enums";
import Board from "@/components/board";
import { usePlayersData } from "@/hooks/usePlayersData";

export default function BoardContainer() {
  const screenSize = useScreenSize();
  const boardOrientation = useAtomValue(boardOrientationAtom);
  const showBestMoveArrow = useAtomValue(showBestMoveArrowAtom);
  const coachArrows = useAtomValue(coachArrowsAtom);
  const { white, black } = usePlayersData(gameAtom);

  const boardSize = useMemo(() => {
    const width = screenSize.width;
    const height = screenSize.height;

    // Stacked layout: leave room under the board for the coach and the move
    // buttons, but don't shrink the board below a comfortable size.
    // 900 is the md layout breakpoint (see pages/index).
    if (window?.innerWidth < 900) {
      return Math.min(width, Math.max(height - 360, Math.min(width, 340)));
    }

    // Side by side: leave the review panel at least ~420px (700px on wide screens).
    const panel = window.innerWidth < 1200 ? 460 : 700;
    return Math.min(width - panel, height * 0.92);
  }, [screenSize]);

  return (
    <Board
      id="AnalysisBoard"
      boardSize={boardSize}
      canPlay={true}
      gameAtom={boardAtom}
      whitePlayer={white}
      blackPlayer={black}
      boardOrientation={boardOrientation ? Color.White : Color.Black}
      currentPositionAtom={currentPositionAtom}
      showBestMoveArrow={showBestMoveArrow}
      showPlayerMoveIconAtom={showPlayerMoveIconAtom}
      showEvaluationBar={true}
      extraArrows={coachArrows}
    />
  );
}
