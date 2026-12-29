// "Review my last 10 games": analyzes the recent games you haven't reviewed
// yet, one after another, and saves each to your coach history, so the Coach,
// Practice, Openings and Roadmap pages fill up without opening every game.
import {
  buildRecord,
  findRecord,
  isExcluded,
  getGameId,
  upsertRecord,
} from "@/lib/coachHistory";
import { getEvaluateGameParams, getGameFromPgn } from "@/lib/chess";
import { isWasmSupported } from "@/lib/engine/shared";
import { UciEngine } from "@/lib/engine/uciEngine";
import { MyGame } from "@/lib/myAccounts";
import { pickEngine } from "@/hooks/useEngine";
import {
  engineDepthAtom,
  engineMultiPvAtom,
  engineNameAtom,
  engineWorkersNbAtom,
} from "@/sections/analysis/states";
import { EngineName } from "@/types/enums";
import { Icon } from "@iconify/react";
import { Box, Button, LinearProgress, Stack, Typography } from "@mui/material";
import { useAtomValue } from "jotai";
import NextLink from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveEval } from "@/lib/evalCache";

const BATCH = 10;

type Status =
  | { kind: "idle" }
  | {
      kind: "running";
      index: number; // game being analyzed, 0-based
      total: number;
      gameProgress: number; // 0-100
      opponent: string;
      startedAt: number;
      doneAt: number[]; // time each finished game took, ms
    }
  | {
      kind: "done";
      reviewed: number;
      failed: number;
      stopped: boolean;
      noRoom?: boolean; // the browser wouldn't save the last one
    };

const minutes = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m <= 1 ? "about a minute" : `about ${m} minutes`;
};

// Your last 10 games that aren't on the coach yet, oldest first.
export const pendingGames = (games: MyGame[]): MyGame[] => {
  const out: MyGame[] = [];
  for (const g of games.slice(0, BATCH)) {
    try {
      const game = getGameFromPgn(g.pgn);
      if (game.history().length < 2) continue;
      const id = getGameId(game);
      // Not yet counted, and not one you said not to count
      if (!findRecord(id) && !isExcluded(id)) out.push(g);
    } catch {
      /* unreadable PGN */
    }
  }
  return out.reverse();
};

export default function BatchReview({
  games,
  historyTick,
  onStart,
  quiet,
}: {
  games: MyGame[];
  historyTick: number;
  onStart?: () => void; // a run begins
  quiet?: boolean; // the page has a more important button
}) {
  const engineName = useAtomValue(engineNameAtom);
  const depth = useAtomValue(engineDepthAtom);
  const multiPv = useAtomValue(engineMultiPvAtom);
  const workersNb = useAtomValue(engineWorkersNbAtom);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const engineRef = useRef<UciEngine | null>(null);
  const stopRef = useRef(false);
  // Counts for the current run, readable when Stop ends it early.
  const countsRef = useRef({ reviewed: 0, failed: 0 });
  const runRef = useRef(0);

  const todo = useMemo(
    () => pendingGames(games),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [games, historyTick]
  );

  // Leaving the page (or opening a game) stops the batch and frees the CPU.
  useEffect(
    () => () => {
      stopRef.current = true;
      engineRef.current?.shutdown();
    },
    []
  );

  const run = async () => {
    const list = todo;
    if (!list.length) return;
    onStart?.();
    stopRef.current = false;
    const myRun = ++runRef.current;
    // A stopped run must never carry on, even if a pending analysis wakes up.
    const stopped = () => stopRef.current || runRef.current !== myRun;
    const doneAt: number[] = [];
    const counts = { reviewed: 0, failed: 0 };
    let noRoom = false;
    countsRef.current = counts;
    setStatus({
      kind: "running",
      index: 0,
      total: list.length,
      gameProgress: 0,
      opponent: "",
      startedAt: Date.now(),
      doneAt,
    });

    const name =
      engineName !== EngineName.Stockfish11 && !isWasmSupported()
        ? EngineName.Stockfish11
        : engineName;
    try {
      const engine = await pickEngine(name);
      if (stopped()) {
        engine.shutdown(); // stopped while the engine was starting
        return;
      }
      engineRef.current = engine;
    } catch {
      setStatus({
        kind: "done",
        reviewed: 0,
        failed: list.length,
        stopped: false,
      });
      return;
    }

    for (const [index, g] of list.entries()) {
      if (stopped()) break;
      const opponent = (g.mySide === "w" ? g.black : g.white).name;
      const startedAt = Date.now();
      setStatus({
        kind: "running",
        index,
        total: list.length,
        gameProgress: 0,
        opponent,
        startedAt,
        doneAt: [...doneAt],
      });
      try {
        // The last game crashed the engine: start a new one.
        if (!engineRef.current?.getIsReady()) {
          const engine = await pickEngine(name);
          if (stopped()) {
            engine.shutdown();
            break;
          }
          engineRef.current = engine;
        }
        const game = getGameFromPgn(g.pgn);
        const gameEval = await engineRef.current.evaluateGame({
          ...getEvaluateGameParams(game),
          depth,
          multiPv,
          workersNb,
          playersRatings: { white: g.white.rating, black: g.black.rating },
          setEvaluationProgress: (p) =>
            setStatus((s) =>
              s.kind === "running" && s.index === index
                ? { ...s, gameProgress: p }
                : s
            ),
        });
        if (stopped()) break;
        saveEval(getGameId(game), gameEval);
        // Charts order games by savedAt: use when the game was played.
        const record = {
          ...buildRecord(game, gameEval, g.mySide),
          savedAt: g.timestamp ?? Date.now(),
        };
        try {
          upsertRecord(record);
        } catch (e) {
          // No room for this one, so none for the next.
          console.error("Batch review: could not save a game", e);
          noRoom = true;
          break;
        }
        counts.reviewed++;
      } catch (e) {
        if (stopped()) break;
        console.error("Batch review: could not review a game", e);
        counts.failed++;
      }
      doneAt.push(Date.now() - startedAt);
    }

    if (stopped()) return; // stop() already wrapped up this run
    engineRef.current?.shutdown();
    engineRef.current = null;
    setStatus({ kind: "done", ...counts, stopped: false, noRoom });
  };

  // Shutting the engine down leaves the current game's analysis pending
  // forever, so finish the run here instead of waiting for the loop.
  const stop = () => {
    stopRef.current = true;
    runRef.current++;
    engineRef.current?.shutdown();
    engineRef.current = null;
    setStatus({ kind: "done", ...countsRef.current, stopped: true });
  };

  const box = {
    mt: 1,
    mb: 1.5,
    p: 1.5,
    borderRadius: "10px",
    bgcolor: "action.hover",
  };

  // The invitation to review your unreviewed games, with an optional note.
  function offer(note?: string) {
    const allNew = todo.length === Math.min(games.length, BATCH);
    return (
      <Box sx={box} aria-live={note ? "polite" : undefined}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          alignItems={{ xs: "stretch", sm: "center" }}
          justifyContent="space-between"
          gap={1.25}
        >
          <Box>
            <Typography fontSize="0.875rem" fontWeight={600}>
              {allNew
                ? `Review your last ${todo.length} games in one go`
                : `${todo.length} of your last ${Math.min(games.length, BATCH)} games aren't reviewed yet`}
            </Typography>
            <Typography fontSize="0.8rem" color="text.secondary">
              {note ??
                "Your coach learns your habits, and your mistakes become puzzles."}
            </Typography>
          </Box>
          <Button
            variant={quiet ? "outlined" : "contained"}
            size="small"
            onClick={run}
            startIcon={<Icon icon="mdi:play-circle-outline" />}
            sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
          >
            Review {todo.length} game{todo.length === 1 ? "" : "s"}
          </Button>
        </Stack>
      </Box>
    );
  }

  if (status.kind === "running") {
    const overall =
      ((status.index + status.gameProgress / 100) / status.total) * 100;
    const avg = status.doneAt.length
      ? status.doneAt.reduce((a, b) => a + b, 0) / status.doneAt.length
      : 0;
    const left = avg
      ? avg * (status.total - status.index) -
        Math.min(Date.now() - status.startedAt, avg)
      : 0;
    return (
      <Box sx={box} aria-live="polite">
        <Stack direction="row" justifyContent="space-between" gap={1}>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontSize="0.875rem" fontWeight={600}>
              Reviewing game {status.index + 1} of {status.total}
            </Typography>
            <Typography fontSize="0.8rem" color="text.secondary" noWrap>
              {status.opponent
                ? `vs ${status.opponent}`
                : "Starting the engine…"}
              {left > 0 ? ` · ${minutes(left)} left` : ""}
            </Typography>
          </Box>
          <Button
            size="small"
            color="inherit"
            onClick={stop}
            sx={{ color: "text.secondary", flexShrink: 0 }}
          >
            Stop
          </Button>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={overall}
          sx={{ mt: 1, borderRadius: 2 }}
        />
        <Typography fontSize="0.75rem" color="text.secondary" mt={0.75}>
          Keep this page open. Opening a game stops the batch; finished games
          stay saved.
        </Typography>
      </Box>
    );
  }

  if (status.kind === "done") {
    const { reviewed, failed, stopped, noRoom } = status;
    // Stopped before anything new was saved: just go back to the offer.
    if (stopped && reviewed === 0 && todo.length) {
      return offer("Stopped. Start again whenever you like.");
    }
    const anyOnCoach =
      reviewed > 0 || todo.length < Math.min(games.length, BATCH);
    return (
      <Box sx={box} aria-live="polite">
        <Typography fontSize="0.875rem" fontWeight={600}>
          {reviewed === 0
            ? "Sorry, I couldn't review those games."
            : `${stopped ? "Stopped. " : "Done! "}${reviewed} game${reviewed === 1 ? "" : "s"} reviewed${failed ? `, ${failed} couldn't be read` : ""}.`}
        </Typography>
        {noRoom && (
          <Typography fontSize="0.875rem">
            I had to stop: this browser wouldn&apos;t save any more. Its storage
            may be full, or this is a private window.
          </Typography>
        )}
        {anyOnCoach && !noRoom && (
          <Typography fontSize="0.8rem" color="text.secondary">
            Your coach, practice puzzles and opening stats are up to date.
          </Typography>
        )}
        <Stack direction="row" gap={1} mt={1} flexWrap="wrap">
          {anyOnCoach && (
            <Button
              size="small"
              variant="contained"
              component={NextLink}
              href="/coach"
              endIcon={<Icon icon="mdi:arrow-right" />}
            >
              See what your coach found
            </Button>
          )}
          {anyOnCoach && (
            <Button
              size="small"
              color="inherit"
              component={NextLink}
              href="/practice"
            >
              Practice your mistakes
            </Button>
          )}
          {todo.length > 0 && (
            <Button size="small" color="inherit" onClick={run}>
              {reviewed === 0 && !stopped
                ? "Try again"
                : `Review ${todo.length} more`}
            </Button>
          )}
        </Stack>
      </Box>
    );
  }

  if (!todo.length) return null;
  return offer();
}
