import { useGetStarted } from "@/hooks/useGetStarted";
// Practice your own mistakes as puzzles, with the coach next to the board.
import { APP_NAME } from "@/branding";
import Board from "@/components/board";
import CoachAvatar from "@/components/coachAvatar";
import { PageTitle } from "@/components/pageTitle";
import { HISTORY_EVENT, loadHistory } from "@/lib/coachHistory";
import { CoachMood } from "@/lib/commentary";
import { countPracticeDone, GOAL_OPTIONS, setDailyGoal } from "@/lib/habit";
import { useHabit } from "@/components/streakChip";
import { duePuzzles, Puzzle, puzzlesFrom, recordAttempt } from "@/lib/practice";
import { moveLineUciToSan, uciMoveParams } from "@/lib/chess";
import { playSoundFromMove } from "@/lib/sounds";
import { Color, MoveClassification } from "@/types/enums";
import { Icon } from "@iconify/react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { CurrentPosition } from "@/types/eval";
import { atom, useAtom } from "jotai";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";

type Status = "solving" | "wrong" | "solved" | "revealed";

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

export default function PracticePage() {
  const getStarted = useGetStarted();
  const gameAtom = useMemo(() => atom(new Chess()), []);
  // The board needs a stable position atom, or it re-renders forever.
  const positionAtom = useMemo(() => atom<CurrentPosition>({}), []);
  const [game, setGame] = useAtom(gameAtom);
  const [queue, setQueue] = useState<Puzzle[] | null>(null);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<Status>("solving");
  const [missed, setMissed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);
  const [boardSize, setBoardSize] = useState(480);
  const habit = useHabit();
  const router = useRouter();
  const openingsOnly = router.query.focus === "opening";

  useEffect(() => {
    if (!router.isReady) return;
    const load = () =>
      setQueue(
        duePuzzles(
          puzzlesFrom(loadHistory()).filter(
            (p) =>
              !openingsOnly ||
              p.error.phase === "opening" ||
              p.error.tags.includes("opening")
          )
        )
      );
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
  }, [router.isReady, openingsOnly]);

  const puzzle = queue?.[index];

  // Set up the board for each puzzle.
  useEffect(() => {
    if (!puzzle) return;
    setGame(new Chess(puzzle.error.fenBefore));
    setStatus("solving");
    setMissed(false);
    setShowHint(false);
  }, [puzzle, setGame]);

  // Check the student's move.
  useEffect(() => {
    if (!puzzle || (status !== "solving" && status !== "wrong")) return;
    const move = game.history({ verbose: true })[0];
    if (!move) return;
    const uci = move.from + move.to + (move.promotion ?? "");
    if (puzzle.error.goodMoves.includes(uci)) {
      setStatus("solved");
      recordAttempt(puzzle.id, !missed);
      countPracticeDone();
      if (!missed) setSolvedCount((n) => n + 1);
      return;
    }
    setStatus("wrong");
    setMissed(true);
    const t = setTimeout(() => setGame(new Chess(puzzle.error.fenBefore)), 650);
    return () => clearTimeout(t);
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
    recordAttempt(puzzle.id, false);
    countPracticeDone();
    setGame(next);
  };

  const nextPuzzle = () => setIndex((i) => i + 1);

  // ---- what the coach says ----------------------------------------------------
  const you = puzzle?.error.color === "w" ? "White" : "Black";
  let mood: CoachMood = "neutral";
  let title = "";
  let text = "";

  if (queue && !puzzle) {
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
      text = `${game.history()[0] ?? ""} fixes your ${e.label}. Next time you'll see it in the game.`;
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
      text = `In your game vs ${puzzle.opponent} you played ${e.label}, ${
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
      <PageTitle title={`${APP_NAME} · Practice your mistakes`} />

      <Stack
        direction={{ xs: "column-reverse", md: "row" }}
        gap={4}
        alignItems={{ xs: "center", md: "flex-start" }}
        justifyContent="center"
      >
        {puzzle && (
          <Box sx={{ width: boardSize, flexShrink: 0 }}>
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
              whitePlayer={{
                name: puzzle.error.color === "w" ? "You" : puzzle.opponent,
              }}
              blackPlayer={{
                name: puzzle.error.color === "b" ? "You" : puzzle.opponent,
              }}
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
            <Box
              aria-live="polite"
              sx={{
                flex: 1,
                minWidth: 0,
                p: 1.75,
                borderRadius: "16px",
                borderTopLeftRadius: "4px",
                bgcolor: "action.hover",
                border: 1,
                borderColor: "divider",
              }}
            >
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
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      component={NextLink}
                      href={`/?review=${encodeURIComponent(puzzle.recordId)}&ply=${puzzle.error.ply}`}
                    >
                      See it in the game
                    </Button>
                  </>
                )}
                {queue && !puzzle && (
                  <Button
                    size="small"
                    variant="contained"
                    component={NextLink}
                    href={queue.length ? "/roadmap" : getStarted.href}
                  >
                    {queue.length ? "Back to roadmap" : getStarted.cta}
                  </Button>
                )}
              </Stack>
            </Box>
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}
