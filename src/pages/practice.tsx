import { useGetStarted } from "@/hooks/useGetStarted";
import StartHere from "@/sections/loadGame/startHere";
// Practice your own mistakes as puzzles, with the coach next to the board.
import { APP_NAME } from "@/branding";
import { asset } from "@/lib/asset";
import Board from "@/components/board";
import CoachAvatar from "@/components/coachAvatar";
import SpeechBubble from "@/components/speechBubble";
import { PageTitle } from "@/components/pageTitle";
import { HISTORY_EVENT } from "@/lib/coachHistory";
import { CoachMood, keepsAlmostAll } from "@/lib/commentary";
import { DEFAULT_ENGINE } from "@/constants";
import { pickEngine } from "@/hooks/useEngine";
import { UciEngine } from "@/lib/engine/uciEngine";
import { countPracticeDone, GOAL_OPTIONS, setDailyGoal } from "@/lib/habit";
import { useHabit } from "@/components/streakChip";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import {
  duePuzzles,
  nextDueAt,
  Puzzle,
  loadPuzzles,
  recordAttempt,
  moveBefore,
} from "@/lib/practice";
import { moveLineUciToSan, uciMoveParams } from "@/lib/chess";
import { playSoundFromMove } from "@/lib/sounds";
import { Color, MoveClassification } from "@/types/enums";
import { Icon } from "@iconify/react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { CurrentPosition } from "@/types/eval";
import { atom, useAtom, useSetAtom } from "jotai";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";

// checking: a move the review didn't list is being evaluated.
type Status = "solving" | "wrong" | "checking" | "solved" | "revealed";

const HINTS: Record<string, string> = {
  "hung-piece": "Something of yours is in danger. Keep it safe.",
  "missed-material": "There's material to win here.",
  "missed-fork": "One piece can attack two things at once.",
  "missed-mate": "There's a checkmate on the board.",
  "allowed-mate": "Watch out for your king first.",
  "allowed-fork": "Make sure you don't walk into a fork.",
  "threw-advantage": "Keep it simple and safe. You're winning.",
  "missed-quiet": "It's a quiet move, not a capture or a check.",
};

const CLASS_WORD: Partial<Record<MoveClassification, string>> = {
  [MoveClassification.Inaccuracy]: "an inaccuracy",
  [MoveClassification.Mistake]: "a mistake",
  [MoveClassification.Blunder]: "a blunder",
};

const YOU = { name: "You" };
const opponentOf = (puzzle: Puzzle) => ({
  name: puzzle.opponent,
  avatarUrl: puzzle.live ? asset("coach/happy.jpg") : undefined,
});

export default function PracticePage() {
  const getStarted = useGetStarted();
  // Keeps the start box while a review that began there is still going.
  const [started, setStarted] = useState(false);
  const gameAtom = useMemo(() => atom(new Chess()), []);
  // The board needs a stable position atom, or it re-renders forever.
  const positionAtom = useMemo(() => atom<CurrentPosition>({}), []);
  const [game, setGame] = useAtom(gameAtom);
  const setPosition = useSetAtom(positionAtom);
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
  const [queue, setQueue] = useState<Puzzle[] | null>(null);
  // All puzzles done for now: when the next one comes back.
  const [nextDue, setNextDue] = useState<number | undefined>();
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<Status>("solving");
  const [missed, setMissed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  // Solved with a move other than the review's first choice: that move.
  const [altOf, setAltOf] = useState<string | null>(null);
  // Started only when a move needs checking, and stopped on leaving.
  const engineRef = useRef<Promise<UciEngine> | null>(null);
  useEffect(
    () => () => {
      engineRef.current?.then((e) => e.shutdown()).catch(() => {});
    },
    []
  );
  const [boardSize, setBoardSize] = useState(480);
  const habit = useHabit();
  const router = useRouter();
  const openingsOnly = router.query.focus === "opening";
  // Only the mistakes from the game you just played against the coach.
  const onlyGame = router.query.game;

  useEffect(() => {
    if (!router.isReady) return;
    const load = () => {
      const all = loadPuzzles().filter(
        (p) =>
          (!onlyGame || p.recordId === onlyGame) &&
          (!openingsOnly ||
            p.error.phase === "opening" ||
            p.error.tags.includes("opening"))
      );
      setQueue(duePuzzles(all));
      setNextDue(nextDueAt(all));
    };
    load();
    window.addEventListener(HISTORY_EVENT, load);
    const size = () =>
      setBoardSize(
        Math.min(520, window.innerWidth - 48, window.innerHeight - 220)
      );
    size();
    window.addEventListener("resize", size);
    return () => {
      window.removeEventListener(HISTORY_EVENT, load);
      window.removeEventListener("resize", size);
    };
  }, [router.isReady, openingsOnly, onlyGame]);

  const puzzle = queue?.[index];

  // Set up the board for each puzzle.
  useEffect(() => {
    if (!puzzle) return;
    setGame(new Chess(puzzle.error.fenBefore));
    setStatus("solving");
    setMissed(false);
    setShowHint(false);
    setAltOf(null);
  }, [puzzle, setGame]);

  // Highlight the last move: the opponent's, then yours once you play.
  const lastMoveBefore = useMemo(
    () => (puzzle ? moveBefore(puzzle) : undefined),
    [puzzle]
  );
  useEffect(() => {
    const yours = game.history({ verbose: true }).at(-1);
    setPosition({ lastMove: yours ?? lastMoveBefore });
  }, [game, lastMoveBefore, setPosition]);

  // Check the student's move.
  useEffect(() => {
    if (!puzzle || (status !== "solving" && status !== "wrong")) return;
    const move = game.history({ verbose: true })[0];
    if (!move) return;
    const uci = move.from + move.to + (move.promotion ?? "");
    const e = puzzle.error;
    const solve = (alt: boolean) => {
      setStatus("solved");
      flash(true);
      setAltOf(alt && e.goodMoves[0] ? e.goodMoves[0] : null);
      recordAttempt(puzzle.id, !missed);
      countPracticeDone();
      if (!missed) setSolvedCount((n) => n + 1);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    const fail = () => {
      setStatus("wrong");
      flash(false);
      setMissed(true);
      timer = setTimeout(() => setGame(new Chess(e.fenBefore)), 650);
    };
    if (e.goodMoves.includes(uci) || game.isCheckmate()) solve(false);
    else if (move.san === e.san || game.isDraw()) fail();
    else {
      // Not a move the review listed: it can still be just as good. Ask the
      // engine about the position before and after, at the same depth.
      setStatus("checking");
      (async () => {
        let ok = false;
        try {
          engineRef.current ??= pickEngine(DEFAULT_ENGINE);
          const engine = await engineRef.current;
          // (the engine takes 2 to 6 lines; only the first is used)
          const params = { depth: 16, multiPv: 2, useCloud: false };
          const before = await engine.evaluatePositionWithUpdate({
            ...params,
            fen: e.fenBefore,
          });
          const after = await engine.evaluatePositionWithUpdate({
            ...params,
            fen: game.fen(),
          });
          ok = keepsAlmostAll(before.lines[0], after.lines[0], e.color);
        } catch {
          ok = false;
        }
        if (done) return;
        if (ok) solve(true);
        else fail();
      })();
    }
    return () => {
      done = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const reveal = () => {
    if (!puzzle) return;
    const next = new Chess(puzzle.error.fenBefore);
    try {
      const m = next.move(uciMoveParams(puzzle.error.goodMoves[0]));
      playSoundFromMove(m);
    } catch {
      /* ignore */
    }
    setStatus("revealed");
    // The puzzle comes back soon, but only solving counts toward the goal.
    recordAttempt(puzzle.id, false);
    setGame(next);
  };

  const nextPuzzle = () => setIndex((i) => i + 1);

  // ---- what the coach says ----------------------------------------------------
  const you = puzzle?.error.color === "w" ? "White" : "Black";
  let mood: CoachMood = "neutral";
  let title = "";
  let text = "";

  if (queue && !queue.length && nextDue) {
    // Puzzles exist, none due yet.
    const mins = Math.max(1, Math.round((nextDue - Date.now()) / 60000));
    mood = "happy";
    title = "All caught up!";
    text = `Your next puzzle comes back in ${
      mins < 60
        ? `about ${mins} minute${mins > 1 ? "s" : ""}`
        : mins < 48 * 60
          ? `about ${Math.round(mins / 60)} hour${Math.round(mins / 60) > 1 ? "s" : ""}`
          : `about ${Math.round(mins / 1440)} days`
    }. Review more games to get new ones.`;
  } else if (queue && !puzzle) {
    mood = queue.length ? "excited" : "happy";
    title = queue.length ? "All done for today!" : "Nothing to practice yet.";
    text = queue.length
      ? `You solved ${solvedCount} of ${queue.length} on the first try. Your misses will come back soon, and the ones you got right come back in a few days.`
      : `Every mistake you make in your own games becomes a puzzle here. ${getStarted.hint}`;
  } else if (puzzle) {
    const e = puzzle.error;
    const tag = e.tags.find((t) => HINTS[t]);
    if (status === "solved") {
      mood = "excited";
      title = missed ? "There it is!" : "Yes! That's the move.";
      text = `${game.history()[0] ?? ""} fixes your ${e.label}.${
        altOf
          ? ` ${moveLineUciToSan(e.fenBefore)(altOf)} was the engine's first choice, but yours works just as well.`
          : " Next time you'll see it in the game."
      }`;
    } else if (status === "checking") {
      mood = "thinking";
      title = "Let me check that move…";
      text =
        "It wasn't one of the engine's first picks, so I'm working out how good it is.";
    } else if (status === "revealed") {
      mood = "neutral";
      const san = moveLineUciToSan(e.fenBefore)(e.goodMoves[0]);
      title = `The move was ${san}.`;
      text = "I'll bring this one back soon so it sticks.";
    } else {
      mood = status === "wrong" ? "thinking" : "neutral";
      title =
        status === "wrong"
          ? "Not quite. Try again."
          : `Find a better move for ${you}.`;
      text = `In your game ${puzzle.live ? "against me" : `vs ${puzzle.opponent}`} you played ${e.label}, ${
        (e.classification && CLASS_WORD[e.classification]) ?? "a mistake"
      }.`;
      if (showHint && tag) text += ` Hint: ${HINTS[tag]}`;
    }
  }

  // Just hit today's goal: celebrate it.
  if (
    habit &&
    habit.today === habit.goal &&
    (status === "solved" || status === "revealed" || (queue && !puzzle))
  ) {
    mood = "excited";
    text += ` That's your daily goal done: ${habit.streak}-day streak!`;
  }

  return (
    <Box sx={{ maxWidth: 1100, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle
        title={`${APP_NAME} · Practice your mistakes`}
        heading="Practice your mistakes"
      />

      <Stack
        direction={{ xs: "column-reverse", md: "row" }}
        gap={4}
        alignItems={{ xs: "center", md: "flex-start" }}
        justifyContent="center"
      >
        {puzzle && (
          <Box ref={boardBoxRef} sx={{ width: boardSize, flexShrink: 0 }}>
            <Board
              id="PracticeBoard"
              boardSize={boardSize}
              gameAtom={gameAtom}
              currentPositionAtom={positionAtom}
              canPlay={
                status === "solving" || status === "wrong"
                  ? puzzle.error.color === "w"
                    ? Color.White
                    : Color.Black
                  : false
              }
              boardOrientation={
                puzzle.error.color === "w" ? Color.White : Color.Black
              }
              whitePlayer={
                puzzle.error.color === "w" ? YOU : opponentOf(puzzle)
              }
              blackPlayer={
                puzzle.error.color === "b" ? YOU : opponentOf(puzzle)
              }
            />
          </Box>
        )}

        <Box sx={{ flex: 1, maxWidth: 480, width: "100%", pt: { md: 6 } }}>
          {queue && puzzle && (
            <Typography
              variant="overline"
              color="text.secondary"
              sx={{ letterSpacing: "0.08em", display: "block", mb: 1 }}
            >
              {openingsOnly ? "Opening practice" : "Practice"} · {index + 1} of{" "}
              {queue.length}
            </Typography>
          )}
          {/* The streak row only once there's something to practice. */}
          {habit &&
            (habit.streak > 0 || habit.today > 0 || !!queue?.length) && (
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                gap={1}
                flexWrap="wrap"
                sx={{ mb: 1.5 }}
              >
                <Typography
                  fontSize="0.85rem"
                  color="text.secondary"
                  sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
                >
                  <Icon
                    icon="mdi:fire"
                    color={
                      habit.streak || habit.doneToday ? "#E8833A" : undefined
                    }
                  />
                  {habit.streak > 0
                    ? `${habit.streak}-day streak`
                    : "Start a streak"}{" "}
                  · today {Math.min(habit.today, habit.goal)}/{habit.goal}
                  {habit.doneToday && " ✓"}
                </Typography>
                <Stack direction="row" alignItems="center" gap={0.5}>
                  <Typography fontSize="0.78rem" color="text.secondary">
                    Daily goal
                  </Typography>
                  {GOAL_OPTIONS.map((g) => (
                    <Button
                      key={g}
                      size="small"
                      variant={habit.goal === g ? "contained" : "text"}
                      color={habit.goal === g ? "primary" : "inherit"}
                      onClick={() => setDailyGoal(g)}
                      sx={{ minWidth: 0, px: 1, py: 0.1, fontSize: "0.78rem" }}
                    >
                      {g}
                    </Button>
                  ))}
                </Stack>
              </Stack>
            )}
          <Stack direction="row" spacing={1.5} alignItems="flex-start">
            <CoachAvatar
              mood={mood}
              size={72}
              bounceKey={`${index}|${status}`}
            />
            <SpeechBubble aria-live="polite" p={1.75}>
              <Typography fontWeight={600} mb={0.5}>
                {title || "Loading your mistakes…"}
              </Typography>
              {text && (
                <Typography color="text.secondary" fontSize="0.92rem">
                  {text}
                </Typography>
              )}

              <Stack direction="row" gap={0.75} flexWrap="wrap" mt={1.5}>
                {puzzle && (status === "solving" || status === "wrong") && (
                  <>
                    {!showHint && puzzle.error.tags.some((t) => HINTS[t]) && (
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        startIcon={<Icon icon="mdi:lightbulb-outline" />}
                        onClick={() => setShowHint(true)}
                      >
                        Hint
                      </Button>
                    )}
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      startIcon={<Icon icon="mdi:eye-outline" />}
                      onClick={reveal}
                    >
                      Show answer
                    </Button>
                  </>
                )}
                {puzzle && (status === "solved" || status === "revealed") && (
                  <>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<Icon icon="mdi:arrow-right" />}
                      onClick={nextPuzzle}
                    >
                      Next puzzle
                    </Button>
                    {!puzzle.live && (
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        component={NextLink}
                        href={`/?review=${encodeURIComponent(puzzle.recordId)}&ply=${puzzle.error.ply}`}
                      >
                        See it in the game
                      </Button>
                    )}
                  </>
                )}
                {queue && !puzzle && (queue.length > 0 || !!nextDue) && (
                  <Button
                    size="small"
                    variant="contained"
                    component={NextLink}
                    href={onlyGame ? "/play" : "/roadmap"}
                  >
                    {onlyGame ? "Back to the game" : "Back to roadmap"}
                  </Button>
                )}
              </Stack>
              {((queue && queue.length === 0 && !nextDue) || started) && (
                <Box sx={{ mt: 1.5 }}>
                  <StartHere onStart={() => setStarted(true)} />
                </Box>
              )}
            </SpeechBubble>
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}
