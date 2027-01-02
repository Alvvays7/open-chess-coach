// The coach's "Show why": an engine line played out on the board, one move at
// a time, with a short sentence for each move and a summary at the end.
import { uciMoveParams } from "@/lib/chess";
import { Chess, Move } from "chess.js";

export type LinePurpose =
  | "why" // what goes wrong after a mistake
  | "idea" // the plan behind a good move
  | "best"; // the move that should have been played

const PIECE: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const sideName = (c: "w" | "b") => (c === "w" ? "White" : "Black");

// Plays the engine's moves (UCI) from a position. Stops at the first move
// that isn't legal, and keeps going a little longer to finish an exchange or
// when it ends in mate.
export const buildLine = (fen: string, pv: string[], maxPlies = 8): Move[] => {
  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of pv) {
    const last = moves.at(-1);
    // Stopping between a capture and the one that takes back would make it
    // look like a piece was lost. (A single move is just that move.)
    const takesBack =
      maxPlies > 1 && !!last?.captured && uci.slice(2, 4) === last.to;
    if (moves.length >= maxPlies && !takesBack) break;
    try {
      moves.push(chess.move(uciMoveParams(uci)));
    } catch {
      break;
    }
    if (chess.isGameOver()) break;
  }
  // A forced mate a few moves past the cut is worth showing in full.
  if (!chess.isGameOver() && pv.length <= 12 && pv.length > moves.length) {
    const rest = new Chess(chess.fen());
    const extra: Move[] = [];
    for (const uci of pv.slice(moves.length)) {
      try {
        extra.push(rest.move(uciMoveParams(uci)));
      } catch {
        break;
      }
    }
    if (rest.isCheckmate()) moves.push(...extra);
  }
  return moves;
};

// "Black plays Nxe4, taking your knight, with check." studentDefends: the
// line punishes the student's own mistake, so their moves are the best
// they can do, not their choice.
export const describeMove = (
  m: Move,
  student: "w" | "b",
  studentDefends: boolean
): string => {
  const mine = m.color === student;
  const start = mine
    ? studentDefends
      ? `Your best answer is ${m.san}`
      : `You play ${m.san}`
    : `${sideName(m.color)} plays ${m.san}`;
  if (m.san.endsWith("#")) return `${start}. Checkmate.`;
  const parts: string[] = [];
  if (m.captured) {
    const owner = mine ? `${sideName(m.color === "w" ? "b" : "w")}'s` : "your";
    parts.push(`taking ${owner} ${PIECE[m.captured]}`);
  }
  if (m.promotion) parts.push(`making a new ${PIECE[m.promotion]}`);
  if (m.san.startsWith("O-O")) parts.push("castling");
  let s = start + (parts.length ? `, ${parts.join(" and ")}` : "");
  if (m.san.endsWith("+")) s += ", with check";
  return s + ".";
};

const material = (fen: string, color: "w" | "b") => {
  let total = 0;
  for (const row of new Chess(fen).board())
    for (const sq of row)
      if (sq) total += (sq.color === color ? 1 : -1) * VALUE[sq.type];
  return total;
};

const amount = (n: number) =>
  n === 1
    ? "a pawn"
    : n === 3
      ? "a piece"
      : n === 5
        ? "a rook's worth"
        : n === 9
          ? "a queen's worth"
          : `${n} points of material`;

// Where to start counting what a line wins or loses: from the move it's about,
// or earlier when that move was part of an exchange already under way.
export const countFrom = (
  gameMoves: Move[],
  startPly: number,
  lineMoves: Move[],
  purpose: LinePurpose
): string | undefined => {
  let i = purpose === "best" ? startPly : Math.max(startPly - 1, 0);
  let move = purpose === "best" ? lineMoves[0] : gameMoves[i];
  while (
    i > 0 &&
    move?.captured &&
    gameMoves[i - 1].captured &&
    gameMoves[i - 1].to === move.to
  )
    move = gameMoves[--i];
  return move?.before;
};

// Where the line leaves things, for the student. startFen is where the
// counting starts (see countFrom). lineEval is the engine's
// score of the line (White's point of view, as stored).
export const summarizeLine = (
  startFen: string,
  moves: Move[],
  student: "w" | "b",
  purpose: LinePurpose,
  lineEval?: { cp?: number; mate?: number }
): string => {
  const last = moves.at(-1);
  if (!last) return "";
  // A best move can be the other side's too.
  const theirs = purpose === "best" && moves[0].color !== student;
  if (last.san.endsWith("#"))
    return last.color === (purpose === "best" ? moves[0].color : student)
      ? "That's why the move is so strong."
      : "That's what the move allowed.";
  const diff = material(last.after, student) - material(startFen, student);
  const sign = student === "w" ? 1 : -1;
  const mate = lineEval?.mate !== undefined ? lineEval.mate * sign : undefined;
  const cp =
    lineEval?.cp !== undefined ? (lineEval.cp * sign) / 100 : undefined;
  const opp = sideName(student === "w" ? "b" : "w");

  if (mate !== undefined && mate !== 0) {
    // The mate was counted from the line's start: some of it was just shown.
    const winner = mate > 0 === (student === "w") ? "w" : "b";
    const shown = moves.filter((m) => m.color === winner).length;
    const left = Math.abs(mate) - shown;
    const how = left > 0 ? ` in ${left}` : "";
    return mate > 0
      ? `From here you have a forced checkmate${how}.`
      : `From here ${opp} has a forced checkmate${how}.`;
  }
  if (diff <= -1) {
    if (purpose !== "best" || theirs)
      return `In the end this costs you ${amount(-diff)}.`;
    // A lost position isn't worth anything: the best move only limits it.
    return cp !== undefined && cp <= -1
      ? `This still costs you ${amount(-diff)}, but the other moves are worse.`
      : `You give up ${amount(-diff)} here, but the position is worth it.`;
  }
  if (diff >= 1)
    return theirs
      ? `You still come out ${amount(diff)} ahead.`
      : `In the end you win ${amount(diff)} this way.`;
  const traded = moves.some((m) => m.captured || m.promotion);
  if (cp !== undefined && Math.abs(cp) >= 1)
    return cp > 0
      ? `${traded ? "The material comes out even" : "No material changes hands"}, but your position is clearly better (${cp > 0 ? "+" : ""}${cp.toFixed(1)}).`
      : `${traded ? "The material comes out even" : "No material is lost yet"}, but ${opp}'s position is clearly better (${cp.toFixed(1)}).`;
  return "The position stays roughly level.";
};
