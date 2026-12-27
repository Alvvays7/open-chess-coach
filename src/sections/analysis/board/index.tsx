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
import { useGameScore } from "../hooks/useGameScore";

export default function BoardContainer() {
  const screenSize = useScreenSize();
  const boardOrientation = useAtomValue(boardOrientationAtom);
  const showBestMoveArrow = useAtomValue(showBestMoveArrowAtom);
  const coachArrows = useAtomValue(coachArrowsAtom);
  const { white, black } = usePlayersData(gameAtom);
  const accuracy = useGameScore()?.accuracy;

  // Stacked layout: leave room under the board for the coach's words and the
  // buttons. Worked out again only when the width changes: a phone's address
  // bar comes and goes while you scroll, and the board must stay put.
  const stackedSize = useMemo(
    () =>
      Math.min(
        screenSize.width,
        Math.max(window.innerHeight - 363, Math.min(screenSize.width, 290))
      ),
    [screenSize.width]
  );
  // Side by side (900 is the md breakpoint): leave room for the panel, and
  // for the player rows above and below the board.
  const panel = window.innerWidth < 1200 ? 430 : 512;
  const boardSize =
    window.innerWidth < 900
      ? stackedSize
      : Math.min(screenSize.width - panel, window.innerHeight - 196);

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
      accuracy={accuracy}
      slimPlayers={window?.innerWidth < 900}
    />
  );
}
