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
// that isn't legal, and keeps going a little longer when it ends in mate.
export const buildLine = (fen: string, pv: string[], maxPlies = 8): Move[] => {
  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of pv) {
    if (moves.length >= maxPlies) break;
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

// Where the line leaves things, for the student. lineEval is the engine's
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
  if (last.san.endsWith("#"))
    return last.color === student
      ? "That's why the move is so strong."
      : "That's what the move allowed.";
  const diff = material(last.after, student) - material(startFen, student);
  const sign = student === "w" ? 1 : -1;
  const mate = lineEval?.mate !== undefined ? lineEval.mate * sign : undefined;
  const cp =
    lineEval?.cp !== undefined ? (lineEval.cp * sign) / 100 : undefined;
  const opp = sideName(student === "w" ? "b" : "w");

  if (mate !== undefined && mate !== 0)
    return mate > 0
      ? `From here you have a forced checkmate in ${mate}.`
      : `From here ${opp} has a forced checkmate in ${-mate}.`;
  if (diff <= -1)
    return purpose === "best"
      ? `You give up ${amount(-diff)} here, but the position is worth it.`
      : `In the end you're down ${amount(-diff)}. That's the cost of the move.`;
  if (diff >= 1) return `In the end you're up ${amount(diff)}.`;
  if (cp !== undefined && Math.abs(cp) >= 1)
    return cp > 0
      ? `No material changes hands, but your position is clearly better (${cp > 0 ? "+" : ""}${cp.toFixed(1)}).`
      : `No material is lost yet, but ${opp}'s position is clearly better (${cp.toFixed(1)}).`;
  return "The position stays roughly level.";
};
