// The coach's two modes besides plain commentary: Retry (find a better move
// on the board, or punish the opponent's mistake) and a line played out on the
// board (Show why, Best move). CoachBubble shows them; these hooks run them.
import { isGoodRetry, keepsAlmostAll } from "@/lib/commentary";
import { moveLineUciToSan } from "@/lib/chess";
import { CLASSIFICATION_COLORS } from "@/constants";
import { MoveClassification } from "@/types/enums";
import { playSoundFromMove } from "@/lib/sounds";
import { isTalking } from "@/lib/voice";
import { Chess, Move } from "chess.js";
import { atom, useSetAtom } from "jotai";
import { useEffect, useMemo } from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";
import { CurrentPosition, GameEval } from "@/types/eval";
import { buildLine, LinePurpose } from "./coachLine";

export type CoachMode =
  | { kind: "normal" }
  | {
      kind: "retry";
      idx: number; // ply of the move being retried
      fenBefore: string;
      color: "w" | "b";
      // checking: the move isn't one the engine listed, so it is being
      // evaluated before the coach says whether it works.
      result?: "wrong" | "correct" | "checking";
      tries: number;
      answerSan?: string;
      bestSan?: string; // the engine's first choice, when the answer wasn't it
      // Punish it: find the best reply to the opponent's mistake, instead of
      // a better version of your own move.
      punish?: boolean;
    }
  | {
      // An engine line played out on the board, one move at a time.
      kind: "line";
      idx: number; // the game ply the line is about
      returnTo?: number; // the ply Back to game returns to, if not idx
      startPly: number; // game moves on the board before the line starts
      purpose: LinePurpose;
      moves: string[]; // UCI
      lineEval?: { cp?: number; mate?: number };
      title: string;
      intro: string;
      studentDefends: boolean;
      aiKey?: string; // the move the AI explains, "<fen before>|<san>"
      erred?: boolean; // the line follows the student's own mistake
      playing: boolean;
    };

export const coachModeAtom = atom<CoachMode>({ kind: "normal" });

// Back and Next through the line the coach is showing; null in the game.
export const lineStepsAtom = atom<{
  back?: () => void;
  next?: () => void;
} | null>(null);

// True while the student is looking for a better move: hide anything that gives it away.
export const isRetryingAtom = atom((get) => {
  const mode = get(coachModeAtom);
  return mode.kind === "retry" && mode.result !== "correct";
});

export const toUci = (m: { from: string; to: string; promotion?: string }) =>
  m.from + m.to + (m.promotion ?? "");

type Side = "w" | "b";
type SetMode = (mode: CoachMode) => void;

// Show why / Best move: plays an engine line on the board, one move at a
// time, with an arrow for the next move and arrow keys to step through it.
export function useLinePlayer({
  mode,
  setMode,
  game,
  gameMoves,
  board,
  setBoard,
  student,
  setShowArrow,
  setCoachArrows,
  exitMode,
}: {
  mode: CoachMode;
  setMode: SetMode;
  game: Chess;
  gameMoves: Move[];
  board: Chess;
  setBoard: (board: Chess) => void;
  student: Side;
  setShowArrow: (show: boolean) => void;
  setCoachArrows: (arrows: Arrow[]) => void;
  exitMode: () => void;
}) {
  // The line's moves in full (for names, numbers and the narration).
  const lineMoves = useMemo(() => {
    if (mode.kind !== "line") return [];
    const start =
      mode.startPly === 0
        ? gameMoves[0]?.before
        : gameMoves[mode.startPly - 1]?.after;
    return start ? buildLine(start, mode.moves) : [];
  }, [mode, gameMoves]);

  // Where the board is in the line: how many of its moves are played, and
  // whether the student went their own way (exploring). undefined: the board
  // left the line's position altogether.
  const line = useMemo(() => {
    if (mode.kind !== "line") return undefined;
    const boardMoves = board.history({ verbose: true });
    if (boardMoves.length < mode.startPly) return undefined;
    for (let i = 0; i < mode.startPly; i++)
      if (boardMoves[i].san !== gameMoves[i]?.san) return undefined;
    let step = 0;
    while (
      step < lineMoves.length &&
      mode.startPly + step < boardMoves.length &&
      boardMoves[mode.startPly + step].san === lineMoves[step].san
    )
      step++;
    return {
      step,
      exploring: boardMoves.length > mode.startPly + step,
      atEnd: step >= lineMoves.length,
    };
  }, [mode, board, gameMoves, lineMoves]);

  // The board for step n of the line: the game up to the start, then n moves.
  const goStep = (n: number, keepPlaying = false) => {
    if (mode.kind !== "line") return;
    const target = Math.max(0, Math.min(n, lineMoves.length));
    const next = new Chess();
    next.loadPgn(game.pgn());
    while (next.history().length > mode.startPly) next.undo();
    let played: Move | null = null;
    for (const m of lineMoves.slice(0, target)) {
      try {
        played = next.move({ from: m.from, to: m.to, promotion: m.promotion });
      } catch {
        break;
      }
    }
    setBoard(next);
    if (played) playSoundFromMove(played);
    if (!keepPlaying && mode.playing) setMode({ ...mode, playing: false });
  };

  const startLine = (
    m: Omit<Extract<CoachMode, { kind: "line" }>, "kind" | "playing">
  ) => {
    const next = new Chess();
    next.loadPgn(game.pgn());
    while (next.history().length > m.startPly) next.undo();
    setBoard(next);
    setShowArrow(false);
    setMode({ kind: "line", playing: true, ...m });
  };

  // Left the line's position (another game move, Back to game…): stop.
  useEffect(() => {
    if (mode.kind === "line" && !line) exitMode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode.kind, line]);

  // Play the line by itself, one move at a time, until the end or a pause.
  useEffect(() => {
    if (mode.kind !== "line" || !mode.playing || !line || line.exploring)
      return undefined;
    if (line.atEnd) {
      setMode({ ...mode, playing: false });
      return undefined;
    }
    // With his voice on, each move waits until he has said his words.
    let waited = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      if (isTalking() && waited++ < 60) t = setTimeout(next, 250);
      else goStep(line.step + 1, true);
    };
    t = setTimeout(next, line.step === 0 ? 900 : 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, line?.step, line?.exploring]);

  // An arrow for the line's next move: red for the side that punishes,
  // green for the student's own good moves, blue for their forced replies.
  // Kept as a string so the board only redraws when the arrow changes (a
  // redraw would drop a piece the student has just picked up).
  const arrowKey = (() => {
    if (mode.kind !== "line" || !line || line.exploring || line.atEnd)
      return "";
    const m = lineMoves[line.step];
    const color =
      m.color === student && !mode.studentDefends
        ? CLASSIFICATION_COLORS[MoveClassification.Best]
        : m.color === student
          ? CLASSIFICATION_COLORS[MoveClassification.Perfect]
          : CLASSIFICATION_COLORS[MoveClassification.Blunder];
    return `${m.from} ${m.to} ${color}`;
  })();
  useEffect(() => {
    setCoachArrows(arrowKey ? [arrowKey.split(" ") as Arrow] : []);
  }, [arrowKey, setCoachArrows]);

  // Back and Next (and the arrow keys) step through the line, not the game.
  const setLineSteps = useSetAtom(lineStepsAtom);
  useEffect(() => {
    if (mode.kind !== "line" || !line || line.exploring) return undefined;
    setLineSteps({
      back: line.step > 0 ? () => goStep(line.step - 1) : undefined,
      next: line.atEnd ? undefined : () => goStep(line.step + 1),
    });
    return () => setLineSteps(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, line]);

  return { lineMoves, line, goStep, startLine };
}

// Retry: judges the move the student plays on the board, and puts the
// position back after a wrong try.
export function useRetryJudge({
  mode,
  setMode,
  game,
  board,
  boardMoves,
  gameEval,
  position,
  goToMove,
  setShowArrow,
  exitMode,
}: {
  mode: CoachMode;
  setMode: SetMode;
  game: Chess;
  board: Chess;
  boardMoves: Move[];
  gameEval: GameEval | undefined;
  position: CurrentPosition;
  goToMove: (ply: number, game: Chess) => void;
  setShowArrow: (show: boolean) => void;
  exitMode: () => void;
}) {
  // Retry: check the move the student plays on the board.
  useEffect(() => {
    if (mode.kind === "normal" || mode.kind === "line") return undefined;
    const n = boardMoves.length;
    const target = mode.idx;
    if (n < target - 1 || n > target) {
      // the student navigated away
      exitMode();
      return undefined;
    }
    if (mode.result === "correct") return undefined;
    const last = boardMoves.at(-1);
    if (n !== target || !last || last.before !== mode.fenBefore)
      return undefined;

    const lines = gameEval?.positions[target - 1]?.lines ?? [];
    const uci = toUci(last);
    const best = lines[0];
    const correct = () => {
      setMode({
        ...mode,
        result: "correct",
        answerSan: last.san,
        bestSan:
          best?.pv[0] && best.pv[0] !== uci
            ? moveLineUciToSan(mode.fenBefore)(best.pv[0])
            : undefined,
      });
      setShowArrow(true);
    };
    const wrong = () =>
      setMode({ ...mode, result: "wrong", tries: mode.tries + 1 });
    if (board.isCheckmate() || isGoodRetry(uci, lines, mode.color)) correct();
    else if (lines.some((l) => l.pv[0] === uci)) wrong();
    else if (board.isDraw()) {
      // A draw is worth 0: right only if the position was no better than that.
      const draw = { pv: [], depth: 0, multiPv: 1, cp: 0 };
      if (keepsAlmostAll(best, draw, mode.color)) correct();
      else wrong();
    } else setMode({ ...mode, result: "checking" });
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  // A move the engine didn't list: judge it once its own evaluation is in.
  useEffect(() => {
    if (mode.kind !== "retry" || mode.result !== "checking") return;
    const last = boardMoves.at(-1);
    if (
      boardMoves.length !== mode.idx ||
      !last ||
      last.before !== mode.fenBefore ||
      position.lastMove?.after !== last.after
    )
      return;
    const after = position.eval;
    // moveClassification is only set on the finished evaluation.
    if (!after?.moveClassification || !after.lines.length) return;
    const best = gameEval?.positions[mode.idx - 1]?.lines[0];
    if (keepsAlmostAll(best, after.lines[0], mode.color)) {
      setMode({
        ...mode,
        result: "correct",
        answerSan: last.san,
        bestSan: best?.pv[0]
          ? moveLineUciToSan(mode.fenBefore)(best.pv[0])
          : undefined,
      });
      setShowArrow(true);
    } else setMode({ ...mode, result: "wrong", tries: mode.tries + 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, mode]);

  // A wrong try: put the position back so the student can try again.
  useEffect(() => {
    if (mode.kind !== "retry" || mode.result !== "wrong") return;
    if (boardMoves.length !== mode.idx) return;
    const t = setTimeout(() => goToMove(mode.idx - 1, game), 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, board]);
}
