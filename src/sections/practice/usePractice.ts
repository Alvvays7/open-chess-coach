// A run through your puzzles: the queue, your moves on the board, and what the
// coach says about them.
import { DEFAULT_ENGINE } from "@/constants";
import { pickEngine } from "@/hooks/useEngine";
import { playUci } from "@/lib/boardFacts";
import { uciMoveParams } from "@/lib/chess";
import { HISTORY_EVENT } from "@/lib/coachHistory";
import { keepsAlmostAll } from "@/lib/commentary";
import { UciEngine } from "@/lib/engine/uciEngine";
import { countPracticeDone, getHabit } from "@/lib/habit";
import {
  duePuzzles,
  focusOn,
  loadPuzzles,
  moveBefore,
  nextDueAt,
  Puzzle,
  recordAttempt,
} from "@/lib/practice";
import { practiceVoice } from "@/lib/practiceVoice";
import { newNotes } from "@/lib/reviewVoice";
import { playSoundFromMove } from "@/lib/sounds";
import { CoachTalk } from "@/sections/playCoach/states";
import { CurrentPosition } from "@/types/eval";
import { Chess } from "chess.js";
import { atom, useAtom, useSetAtom } from "jotai";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// checking: a move the review didn't list is being evaluated.
type Status = "solving" | "wrong" | "checking" | "solved" | "shown";

const START = { status: "solving" as Status, hints: 0, missed: false };

export const usePractice = (flash: (good: boolean) => void) => {
  const gameAtom = useMemo(() => atom(new Chess()), []);
  const positionAtom = useMemo(() => atom<CurrentPosition>({}), []);
  const [game, setGame] = useAtom(gameAtom);
  const setPosition = useSetAtom(positionAtom);
  const [queue, setQueue] = useState<Puzzle[] | null>(null);
  const [nextDue, setNextDue] = useState<number | undefined>();
  const [index, setIndex] = useState(0);
  const [{ status, hints, missed }, setTry] = useState(START);
  const [talk, setTalk] = useState<CoachTalk>({ mood: "neutral", text: "" });
  const [firstTries, setFirstTries] = useState(0);
  const [notes] = useState(newNotes);

  const router = useRouter();
  // "opening", or one pattern from the Coach page.
  const { focus } = router.query;
  // Only the mistakes from the game you just played against the coach.
  const onlyGame = router.query.game;

  const load = useCallback(
    () =>
      focusOn(loadPuzzles(), focus).filter(
        (p) => !onlyGame || p.recordId === onlyGame
      ),
    [onlyGame, focus]
  );
  useEffect(() => {
    if (!router.isReady) return;
    const refresh = () => {
      const all = load();
      setQueue(duePuzzles(all));
      setNextDue(nextDueAt(all));
    };
    refresh();
    // Another set of puzzles starts from its first one.
    setIndex(0);
    setFirstTries(0);
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, [router.isReady, load]);

  const puzzle = queue?.[index];
  const coach = useMemo(
    () => puzzle && practiceVoice(puzzle, notes, index),
    [puzzle, notes, index]
  );

  // Set up the board for each puzzle.
  useEffect(() => {
    if (!puzzle || !coach) return;
    setGame(new Chess(puzzle.error.fenBefore));
    setTry(START);
    setTalk({
      mood: "neutral",
      icon: puzzle.error.classification,
      text: coach.ask(),
    });
  }, [puzzle, coach, setGame]);

  // Highlight the last move: the opponent's, then yours once you play.
  useEffect(() => {
    const yours = game.history({ verbose: true }).at(-1);
    setPosition({ lastMove: yours ?? (puzzle && moveBefore(puzzle)) });
  }, [game, puzzle, setPosition]);

  // Started only when a move needs checking, and stopped on leaving.
  const engineRef = useRef<Promise<UciEngine> | null>(null);
  useEffect(
    () => () => {
      engineRef.current?.then((e) => e.shutdown()).catch(() => {});
    },
    []
  );
  const bestLine = async (fen: string) => {
    engineRef.current ??= pickEngine(DEFAULT_ENGINE);
    try {
      const engine = await engineRef.current;
      // (the engine takes 2 to 6 lines; only the first is used)
      const params = { fen, depth: 16, multiPv: 2, useCloud: false };
      return (await engine.evaluatePositionWithUpdate(params)).lines[0];
    } catch (e) {
      // It couldn't start, or it crashed: the next check starts a new one.
      engineRef.current = null;
      throw e;
    }
  };

  // Check the student's move.
  useEffect(() => {
    const move = game.history({ verbose: true })[0];
    if (!puzzle || !coach || !move) return;
    if (status !== "solving" && status !== "wrong") return;
    const { error } = puzzle;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;

    const solve = () => {
      flash(true);
      recordAttempt(puzzle.id, !missed);
      countPracticeDone();
      if (!missed) setFirstTries((n) => n + 1);
      const { today, goal, streak } = getHabit();
      const reached = today === goal;
      setTry((t) => ({ ...t, status: "solved" }));
      setTalk({
        mood: reached ? "excited" : "happy",
        text:
          coach.solved(move, missed) +
          (reached
            ? ` That's your goal for today${streak > 1 ? `, ${streak} days in a row` : ""}!`
            : ""),
      });
    };
    const fail = (reply?: string) => {
      flash(false);
      setTry((t) => ({ ...t, status: "wrong", missed: true }));
      setTalk({
        mood: "thinking",
        text: coach.wrong(move, playUci(move.after, reply)),
      });
      timer = setTimeout(() => setGame(new Chess(error.fenBefore)), 650);
    };

    if (error.goodMoves.includes(move.lan) || game.isCheckmate()) solve();
    else if (move.san === error.san || game.isDraw()) fail();
    else {
      // Not a move the review listed: it can still be just as good. Ask the
      // engine about the position before and after, at the same depth.
      setTry((t) => ({ ...t, status: "checking" }));
      setTalk({ mood: "thinking", text: coach.checking() });
      (async () => {
        const before = await bestLine(error.fenBefore);
        return { before, after: await bestLine(move.after) };
      })().then(
        ({ before, after }) => {
          if (left) return;
          if (keepsAlmostAll(before, after, error.color)) solve();
          else fail(after?.pv[0]);
        },
        () => {
          // Nobody knows if the move was good, so it isn't called wrong.
          if (left) return;
          setTry((t) => ({ ...t, status: "solving" }));
          setTalk({ mood: "neutral", text: coach.notChecked() });
          setGame(new Chess(error.fenBefore));
        }
      );
    }
    return () => {
      left = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  // An idea first, then the piece.
  const hint = () => {
    const step = hints ? 2 : 1;
    const text = coach?.hint(step);
    setTry((t) => ({ ...t, hints: step }));
    if (text) setTalk({ mood: "thinking", text });
  };

  const show = () => {
    if (!puzzle || !coach) return;
    const next = new Chess(puzzle.error.fenBefore);
    playSoundFromMove(next.move(uciMoveParams(puzzle.error.goodMoves[0])));
    // The puzzle comes back soon, but only solving counts toward the goal.
    recordAttempt(puzzle.id, false);
    setTry((t) => ({ ...t, status: "shown" }));
    setTalk({ mood: "neutral", text: coach.shown() ?? "" });
    setGame(next);
  };

  const next = () => {
    setIndex((i) => i + 1);
    setNextDue(nextDueAt(load()));
  };

  return {
    queue,
    puzzle,
    index,
    firstTries,
    nextDue,
    focus,
    onlyGame,
    gameAtom,
    positionAtom,
    talk,
    canPlay: status === "solving" || status === "wrong",
    done: status === "solved" || status === "shown",
    checking: status === "checking",
    hints,
    hint,
    show,
    next,
  };
};

export type Practice = ReturnType<typeof usePractice>;
