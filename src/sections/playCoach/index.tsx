import { useMediaQuery, useTheme } from "@mui/material";
import { atom, useAtomValue } from "jotai";
import { useState } from "react";
import Board from "@/components/board";
import { asset } from "@/lib/asset";
import { COACH_NAME } from "@/lib/playCoach";
import OpponentPicker from "@/sections/play/opponentPicker";
import PlayPanel from "@/sections/play/playPanel";
import { usePlayBoardSize } from "@/sections/play/usePlayBoardSize";
import { Color } from "@/types/enums";
import LiveGame from "./liveGame";
import NewGame, { Side } from "./newGame";
import { coachBoardAtom, coachGameAtom, matchAtom } from "./states";
import { useCoachGame } from "./useCoachGame";

const showBadgeAtom = atom(true);

export default function PlayCoach() {
  const match = useAtomValue(matchAtom);
  const coach = useCoachGame();
  const boardSize = usePlayBoardSize(380);
  const isPhone = useMediaQuery(useTheme().breakpoints.down("md"));
  const [side, setSide] = useState<Side>(Color.White);

  const you = match?.you ?? (side === Color.Black ? Color.Black : Color.White);
  const student = { name: "You" };
  const opponent = {
    name: COACH_NAME,
    rating: match?.elo,
    avatarUrl: asset("coach/happy.jpg"),
  };

  return (
    <>
      {/* On a phone the start screen comes first, without a board to scroll past. */}
      {(match || !isPhone) && (
        <Board
          id="CoachBoard"
          canPlay={coach.playing && !coach.stopped ? you : false}
          gameAtom={coachGameAtom}
          boardSize={boardSize}
          whitePlayer={you === Color.White ? student : opponent}
          blackPlayer={you === Color.White ? opponent : student}
          boardOrientation={you}
          currentPositionAtom={coachBoardAtom}
          showPlayerMoveIconAtom={showBadgeAtom}
          hidePlayers={isPhone}
        />
      )}

      <PlayPanel>
        {match ? (
          <LiveGame coach={coach} />
        ) : (
          <>
            <OpponentPicker />
            <NewGame side={side} setSide={setSide} onStart={coach.start} />
          </>
        )}
      </PlayPanel>
    </>
  );
}
