import { Box, Stack, useMediaQuery, useTheme } from "@mui/material";
import { atom, useAtomValue } from "jotai";
import { useMemo, useState } from "react";
import { Arrow, Square } from "react-chessboard/dist/chessboard/types";
import Board from "@/components/board";
import { asset } from "@/lib/asset";
import { COACH_NAME } from "@/lib/playCoach";
import OpponentPicker from "@/sections/play/opponentPicker";
import PlayPanel from "@/sections/play/playPanel";
import { usePlayBoardSize } from "@/sections/play/usePlayBoardSize";
import { Color } from "@/types/enums";
import BackToReview from "./backToReview";
import CoachSays from "./coachSays";
import GameControls, { StopChoices } from "./gameControls";
import GameSummary, { Result } from "./gameSummary";
import MoveList from "./moveList";
import NewGame, { Side } from "./newGame";
import { coachBoardAtom, coachGameAtom, CoachTalk, matchAtom } from "./states";
import { useCoachGame } from "./useCoachGame";

const showBadgeAtom = atom(true);

const ELSEWHERE: CoachTalk = {
  mood: "neutral",
  text: "You're playing this game in another tab. You can watch it here, or go on in this one.",
};

const arrow = (uci: string, color: string) =>
  [uci.slice(0, 2), uci.slice(2, 4), color] as Arrow;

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

  // The danger in red while he warns you, or the last step of a hint in green.
  const { elsewhere } = coach;
  const hint = elsewhere ? undefined : coach.hint;
  const stopped = coach.stopped && !elsewhere;
  const talk = elsewhere ? ELSEWHERE : match?.talk;
  const threat = stopped ? match?.talk.threat : undefined;
  const shown = threat ?? (hint?.step === 3 ? hint.uci : undefined);
  const arrows = useMemo(
    () => (shown ? [arrow(shown, threat ? "#d9483b" : "#5fa84a")] : undefined),
    [shown, threat]
  );

  // His voice stops when you move, and goes on through his own move.
  const turn = coach.game
    .history({ verbose: true })
    .filter((move) => move.color === you).length;

  // On a phone, the way back to the review fits under a slightly smaller board.
  const room = isPhone && match?.from ? 48 : 0;
  const board = (
    <Board
      id="CoachBoard"
      canPlay={coach.playing && !coach.stopped && !elsewhere ? you : false}
      gameAtom={coachGameAtom}
      boardSize={boardSize - room}
      whitePlayer={you === Color.White ? student : opponent}
      blackPlayer={you === Color.White ? opponent : student}
      boardOrientation={you}
      currentPositionAtom={coachBoardAtom}
      showPlayerMoveIconAtom={showBadgeAtom}
      hidePlayers={isPhone}
      extraArrows={arrows}
      ringSquare={
        hint?.step === 2 ? (hint.uci.slice(0, 2) as Square) : undefined
      }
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
        <CoachSays talk={talk ?? match.talk} turn={turn} />
        <Box alignSelf="center">{board}</Box>
        {/* The buttons stay where they were during the game, in reach. */}
        {stopped ? (
          <StopChoices coach={coach} />
        ) : (
          <GameControls coach={coach} />
        )}
        {match.over && <Result coach={coach} />}
        {match.over && <GameSummary coach={coach} />}
        <BackToReview coach={coach} />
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
            <CoachSays talk={talk ?? match.talk} turn={turn}>
              {stopped && <StopChoices coach={coach} />}
            </CoachSays>
            {match.over ? (
              <Stack
                spacing={2}
                flex={1}
                pt={2.5}
                borderTop={1}
                borderColor="divider"
              >
                <Result coach={coach} />
                <GameSummary coach={coach} />
              </Stack>
            ) : (
              <MoveList game={coach.game} />
            )}
            <GameControls coach={coach} />
            <BackToReview coach={coach} />
          </>
        ) : (
          newGame
        )}
      </PlayPanel>
    </>
  );
}
