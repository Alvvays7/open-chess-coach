// Practice your own mistakes as puzzles, with the coach next to the board, and
// ready-made puzzles when none of yours are due.
import { APP_NAME } from "@/branding";
import Board from "@/components/board";
import { PageTitle } from "@/components/pageTitle";
import { useGetStarted } from "@/hooks/useGetStarted";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { asset } from "@/lib/asset";
import { isPattern } from "@/lib/patterns";
import { waitFor } from "@/lib/practiceVoice";
import StartHere from "@/sections/loadGame/startHere";
import PlayPanel from "@/sections/play/playPanel";
import { usePlayBoardSize } from "@/sections/play/usePlayBoardSize";
import CoachSays from "@/sections/playCoach/coachSays";
import PracticeControls from "@/sections/practice/practiceControls";
import { Practice, usePractice } from "@/sections/practice/usePractice";
import { Color } from "@/types/enums";
import {
  Box,
  Button,
  Grid2 as Grid,
  Link,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import NextLink from "next/link";
import { RefObject, useRef, useState } from "react";
import { Square } from "react-chessboard/dist/chessboard/types";

const YOU = { name: "You" };

export default function PracticePage() {
  const boardBoxRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  // A green glow around the board when you find the move, a shake when not.
  const flash = (good: boolean) => {
    const board =
      boardBoxRef.current?.querySelector("[data-boardid]")?.parentElement;
    if (!board || reducedMotion) return;
    if (good) {
      const base = getComputedStyle(board).boxShadow;
      const ring = (spread: number, alpha: number) =>
        `0 0 0 ${spread}px rgba(47, 125, 91, ${alpha})` +
        (base && base !== "none" ? `, ${base}` : "");
      board.animate([{ boxShadow: ring(0, 0.6) }, { boxShadow: ring(18, 0) }], {
        duration: 750,
        easing: "ease-out",
      });
    } else {
      board.animate(
        [0, -7, 7, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 380, easing: "ease-in-out" }
      );
    }
  };
  const practice = usePractice(flash);
  const { queue, puzzle } = practice;
  // Keeps the start box while a review that began there is still going.
  const [started, setStarted] = useState(false);

  const startHere = started || (!!queue && !queue.length && !practice.nextDue);

  return (
    <Grid
      container
      justifyContent="center"
      alignItems="start"
      gap={{ xs: 1.5, md: 4 }}
    >
      <PageTitle title={`${APP_NAME} · Practice`} heading="Practice" />
      {queue && puzzle ? (
        <PuzzleBoard practice={practice} boardBoxRef={boardBoxRef} />
      ) : (
        queue && <NoPuzzle practice={practice} />
      )}
      {startHere && (
        <Box width="100%" maxWidth={560} px={2}>
          <StartHere onStart={() => setStarted(true)} />
        </Box>
      )}
    </Grid>
  );
}

interface PuzzleBoardProps {
  practice: Practice;
  boardBoxRef: RefObject<HTMLDivElement | null>;
}

function PuzzleBoard({ practice, boardBoxRef }: PuzzleBoardProps) {
  const { queue, puzzle, index, focus, canPlay, hints } = practice;
  const boardSize = usePlayBoardSize(380);
  const isPhone = useMediaQuery(useTheme().breakpoints.down("md"));
  if (!puzzle || !queue) return null;

  const you = puzzle.error.color === "w" ? Color.White : Color.Black;
  const opponent = {
    name: puzzle.opponent,
    avatarUrl: puzzle.live ? asset("coach/happy.jpg") : undefined,
  };
  const board = (
    <Box ref={boardBoxRef}>
      <Board
        id="PracticeBoard"
        boardSize={boardSize}
        gameAtom={practice.gameAtom}
        currentPositionAtom={practice.positionAtom}
        canPlay={canPlay ? you : false}
        boardOrientation={you}
        whitePlayer={you === Color.White ? YOU : opponent}
        blackPlayer={you === Color.White ? opponent : YOU}
        hidePlayers={isPhone}
        ringSquare={
          hints === 2 && canPlay
            ? (puzzle.error.goodMoves[0].slice(0, 2) as Square)
            : undefined
        }
      />
    </Box>
  );
  // Yours are counted from the last ready-made one, if any came before them.
  const before = queue.slice(0, index).map((p) => !!p.starter);
  const from = before.lastIndexOf(true) + 1;
  const count = `${index - from + 1} of ${queue.length - from}`;
  const coach = (
    <CoachSays
      talk={practice.talk}
      quiet={practice.checking}
      caption={
        puzzle.starter
          ? "From Lichess"
          : `${focus === "opening" ? "Opening " : ""}${count}`
      }
    />
  );
  const controls = (
    <>
      <PracticeControls practice={practice} />
      {puzzle.starter && !practice.nextDue && (
        <Typography variant="body2" color="text.secondary" textAlign="center">
          <Link component={NextLink} href="/coach" color="inherit">
            Review your games
          </Link>{" "}
          to practice your own mistakes.
        </Typography>
      )}
    </>
  );

  // On a phone he sits across the board from you, as in Play.
  return isPhone ? (
    <Stack alignItems="stretch" gap={1.25} width={boardSize}>
      {coach}
      {board}
      {controls}
    </Stack>
  ) : (
    <>
      {board}
      <PlayPanel height="auto">
        {coach}
        {controls}
      </PlayPanel>
    </>
  );
}

// Nothing to solve: all done for now, or no mistakes yet.
function NoPuzzle({ practice }: { practice: Practice }) {
  const { queue, nextDue, firstTries, onlyGame, focus, noMore } = practice;
  const [href, label] = onlyGame
    ? ["/play", "Back to the game"]
    : isPattern(focus)
      ? ["/coach", "Back to your coach"]
      : ["/roadmap", "Back to roadmap"];
  const getStarted = useGetStarted();
  const total = queue?.length ?? 0;
  const back = nextDue
    ? `The next one comes back in ${waitFor(nextDue - Date.now())}.`
    : "";
  const score =
    total > 1 ? `You got ${firstTries} of ${total} on the first try. ` : "";
  const text = noMore
    ? "I couldn't load any more puzzles. Check your connection and try again."
    : total
      ? `That's all of them for now. ${score}${back}`
      : nextDue
        ? `You're all caught up. ${back} New ones come from the games you review.`
        : `Nothing to practice yet. Mistakes from your own games turn into puzzles here. ${getStarted.hint}`;

  return (
    <Box width="100%" maxWidth={560} px={2} pt={{ md: 6 }}>
      <CoachSays talk={{ mood: "happy", text }}>
        {(total > 0 || nextDue) && (
          <Stack direction="row" gap={1}>
            <Button variant="contained" onClick={practice.more}>
              Keep going
            </Button>
            <Button component={NextLink} href={href}>
              {label}
            </Button>
          </Stack>
        )}
      </CoachSays>
    </Box>
  );
}
