import { Stack, useMediaQuery, useTheme } from "@mui/material";
import { atom, useAtomValue } from "jotai";
import { useState } from "react";
import Board from "@/components/board";
import { asset } from "@/lib/asset";
import { COACH_NAME } from "@/lib/playCoach";
import OpponentPicker from "@/sections/play/opponentPicker";
import PlayPanel from "@/sections/play/playPanel";
import { usePlayBoardSize } from "@/sections/play/usePlayBoardSize";
import { Color } from "@/types/enums";
import CoachSays from "./coachSays";
import GameControls from "./gameControls";
import MoveList from "./moveList";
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

  const board = (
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
  );

  const newGame = (
    <>
      <OpponentPicker />
      <NewGame side={side} setSide={setSide} onStart={coach.start} />
    </>
  );

  // On a phone he sits across the board from you, and the start screen has
  // no board to scroll past.
  if (isPhone)
    return match ? (
      <Stack alignItems="stretch" gap={1.25} width={boardSize}>
        <CoachSays talk={match.talk} />
        {board}
        <GameControls coach={coach} />
      </Stack>
    ) : (
      <PlayPanel>{newGame}</PlayPanel>
    );

  return (
    <>
      {board}
      <PlayPanel height={boardSize}>
        {match ? (
          <>
            <CoachSays talk={match.talk} />
            <MoveList game={coach.game} />
            <GameControls coach={coach} />
          </>
        ) : (
          newGame
        )}
      </PlayPanel>
    </>
  );
}
