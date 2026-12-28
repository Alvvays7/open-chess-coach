// A run through your puzzles: the queue, your moves on the board, and what the
// coach says about them. Your own mistakes come first; when none are due,
// ready-made ones follow, one at a time.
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
  movesBefore,
  nextDueAt,
  Puzzle,
  recordAttempt,
} from "@/lib/practice";
import { practiceVoice } from "@/lib/practiceVoice";
import { newNotes } from "@/lib/reviewVoice";
import { playSoundFromMove } from "@/lib/sounds";
import {
  loadStarters,
  pickStarter,
  recordStarter,
  starterPuzzle,
  StarterResult,
} from "@/lib/starters";
import { CoachTalk } from "@/sections/playCoach/states";
import { CurrentPosition } from "@/types/eval";
import { Chess } from "chess.js";
import { atom, useAtom, useSetAtom } from "jotai";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// checking: a move the review didn't list is being evaluated. showing: the
// coach plays your move, and the puzzle goes on. replying: so does the
// opponent's answer.
type Status =
  | "solving"
  | "wrong"
  | "checking"
  | "showing"
  | "replying"
  | "solved"
  | "shown";

const START = {
  status: "solving" as Status,
  hints: 0,
  missed: false,
  helped: false, // he gave a hint somewhere in this puzzle
  shown: false, // or a move
};
// Where you are: the puzzle, your move in it, and all your moves so far.
const FIRST = { index: 0, step: 0, turn: 0 };

// None if they can't be loaded: offline, before they were ever opened.
const nextStarter = async (queue: Puzzle[], turn: number) => {
  const all = await loadStarters().catch(() => []);
  const next = pickStarter(all, { done: queue.map((p) => p.id), turn });
  return next ? [starterPuzzle(next)] : [];
};

export const usePractice = (flash: (good: boolean) => void) => {
  const gameAtom = useMemo(() => atom(new Chess()), []);
  const positionAtom = useMemo(() => atom<CurrentPosition>({}), []);
  const [game, setGame] = useAtom(gameAtom);
  const setPosition = useSetAtom(positionAtom);
  const [queue, setQueue] = useState<Puzzle[] | null>(null);
  const [nextDue, setNextDue] = useState<number | undefined>();
  const [{ index, step, turn }, setAt] = useState(FIRST);
  const [{ status, hints, missed, helped, shown }, setTry] = useState(START);
  const [talk, setTalk] = useState<CoachTalk>({ mood: "neutral", text: "" });
  const [firstTries, setFirstTries] = useState(0);
  const [noMore, setNoMore] = useState(false);
  const [notes] = useState(newNotes);

  const router = useRouter();
  // "opening", or one pattern from the Coach page.
  const { focus } = router.query;
  // Only the mistakes from the game you just played against the coach.
  const onlyGame = router.query.game;
  const onlySome = !!focus || !!onlyGame;

  const load = useCallback(
    () =>
      focusOn(loadPuzzles(), focus).filter(
        (p) => !onlyGame || p.recordId === onlyGame
      ),
    [onlyGame, focus]
  );
  useEffect(() => {
    if (!router.isReady) return;
    let left = false;
    const all = load();
    const due = duePuzzles(all);
    setNextDue(nextDueAt(all));
    // Another set of puzzles starts from its first one.
    setAt(FIRST);
    setFirstTries(0);
    if (due.length || onlySome) setQueue(due);
    else {
      setQueue(null);
      nextStarter([], 0).then(
        (add) => !left && setQueue((q) => (q?.length ? q : add))
      );
    }

    const refresh = () => {
      const all = load();
      // A ready-made puzzle isn't taken away: yours come right after it.
      setQueue((q) => (q?.some((p) => p.starter) ? q : duePuzzles(all)));
      setNextDue(nextDueAt(all));
    };
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => {
      left = true;
      window.removeEventListener(HISTORY_EVENT, refresh);
    };
  }, [router.isReady, load, onlySome]);

  const first = queue?.[index];
  const puzzle = useMemo(
    () => (first?.starter && step ? starterPuzzle(first.starter, step) : first),
    [first, step]
  );
  const coach = useMemo(
    () => puzzle && practiceVoice(puzzle, notes, turn),
    [puzzle, notes, turn]
  );

  // Set up the board for each puzzle.
  useEffect(() => {
    if (!puzzle || !coach) return;
    setGame(new Chess(puzzle.error.fenBefore));
    if (step) return;
    setTry(START);
    // The first ready-made one says where it's from.
    const intro =
      puzzle.starter && !queue?.[index - 1]?.starter
        ? loadPuzzles().length
          ? "Your own mistakes are done for now, so here's a puzzle from Lichess."
          : "Let's start with some puzzles from Lichess."
        : undefined;
    setTalk({
      mood: "neutral",
      icon: puzzle.error.classification,
      text: coach.ask(intro),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (!["solving", "wrong", "showing"].includes(status)) return;
    const { error } = puzzle;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;

    const solve = () => {
      flash(true);
      record(missed ? "missed" : helped ? "helped" : "solved");
      if (!shown) countPracticeDone();
      if (!missed) setFirstTries((n) => n + 1);
      const { today, goal, streak } = getHabit();
      const reached = !shown && today === goal;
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
    // The opponent answers, and it's your move again.
    const goOn = () => {
      const showing = status === "showing";
      if (!showing) flash(true);
      setTry((t) => ({ ...t, status: "replying" }));
      timer = setTimeout(() => {
        const answer =
          puzzle.starter &&
          movesBefore(starterPuzzle(puzzle.starter, step + 1)).at(-1);
        if (!answer) return;
        playSoundFromMove(answer);
        setTry((t) => ({ ...t, status: "solving", hints: 0 }));
        setTalk({
          mood: showing ? "neutral" : "happy",
          text: coach.goesOn(move, answer, showing),
        });
        setAt((a) => ({ ...a, step: a.step + 1, turn: a.turn + 1 }));
      }, 600);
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

    if (game.isCheckmate()) solve();
    else if (error.goodMoves.includes(move.lan))
      if (puzzle.starter && !puzzle.last) goOn();
      else solve();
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

  const record = (result: StarterResult) =>
    puzzle &&
    (puzzle.starter
      ? recordStarter(puzzle.id, result)
      : recordAttempt(puzzle.id, result !== "missed"));

  // An idea first, then the piece.
  const hint = () => {
    const level = hints ? 2 : 1;
    const text = coach?.hint(level);
    setTry((t) => ({ ...t, hints: level, helped: true }));
    if (text) setTalk({ mood: "thinking", text });
  };

  const show = () => {
    if (!puzzle || !coach) return;
    const next = new Chess(puzzle.error.fenBefore);
    playSoundFromMove(next.move(uciMoveParams(puzzle.error.goodMoves[0])));
    // The puzzle comes back soon, but only solving counts toward the goal.
    record("missed");
    setGame(next);
    if (puzzle.starter && !puzzle.last) {
      setTry((t) => ({ ...t, status: "showing", missed: true, shown: true }));
      return;
    }
    setTry((t) => ({ ...t, status: "shown" }));
    setTalk({ mood: "neutral", text: coach.shown() ?? "" });
  };

  // More puzzles once these are done: yours if any are due, else a ready-made
  // one.
  const more = async () => {
    if (onlySome) {
      router.push("/practice");
      return;
    }
    const due = duePuzzles(loadPuzzles());
    const done = queue ?? [];
    const add = due.length ? due : await nextStarter(done, turn + 1);
    setNoMore(!add.length);
    setQueue([...done, ...add]);
    setAt({ index: done.length, step: 0, turn: turn + 1 });
  };

  const next = () => {
    if (puzzle?.starter && index + 1 === queue?.length) {
      more();
      return;
    }
    setAt({ index: index + 1, step: 0, turn: turn + 1 });
    setNextDue(nextDueAt(load()));
  };

  return {
    queue,
    puzzle,
    index,
    firstTries,
    nextDue,
    noMore,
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
    more,
  };
};

export type Practice = ReturnType<typeof usePractice>;
