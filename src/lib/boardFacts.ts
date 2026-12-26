// Plain facts about a move, read off the board: what it attacks, saves or
// forks. Everything the coach says is built from these and the engine's lines.
import { Chess, Color, Move, PieceSymbol, Square } from "chess.js";
import { uciMoveParams } from "@/lib/chess";
import { danger } from "@/lib/humanMoves";

export const PIECE_NAME: Record<PieceSymbol, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
export const VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export const playUci = (fen: string, uci?: string): Move | undefined => {
  if (!uci) return undefined;
  try {
    return new Chess(fen).move(uciMoveParams(uci));
  } catch {
    return undefined;
  }
};

// Pieces worth more than the attacker (or the king) that the piece on `square`
// attacks right after it moves: two or more is a fork.
export const forkTargets = (
  fenAfter: string,
  square: Square
): PieceSymbol[] => {
  try {
    const parts = fenAfter.split(" ");
    parts[1] = parts[1] === "w" ? "b" : "w"; // let the mover "move again"
    parts[3] = "-";
    const c = new Chess(parts.join(" "), { skipValidation: true });
    const attacker = c.get(square);
    if (!attacker) return [];
    const targets = c
      .moves({ square, verbose: true })
      .filter((m) => m.captured)
      .map((m) => m.captured as PieceSymbol);
    // the king can't be "captured" by chess.js, so check for it separately
    const kingSq = c
      .board()
      .flat()
      .find((p) => p && p.type === "k" && p.color !== attacker.color)?.square;
    if (kingSq && c.attackers(kingSq, attacker.color).includes(square)) {
      targets.push("k");
    }
    const worth = targets.filter(
      (t) => t === "k" || VALUE[t] > VALUE[attacker.type]
    );
    return Array.from(new Set(worth));
  } catch {
    return [];
  }
};

// Material for `color` minus the other side's, in pawns (kings left out).
export const materialOf = (fen: string, color: "w" | "b") => {
  let sum = 0;
  for (const row of new Chess(fen).board())
    for (const sq of row)
      if (sq && sq.type !== "k")
        sum += sq.color === color ? VALUE[sq.type] : -VALUE[sq.type];
  return sum;
};

// The most valuable piece of `owner` that the last move put in danger.
export const newlyAttacked = (move: Move, owner: Color, worth = 3) => {
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  return after
    .board()
    .flat()
    .flatMap((p) => (p && p.color === owner ? [p] : []))
    .filter(
      (p) =>
        VALUE[p.type] >= worth &&
        p.type !== "k" &&
        danger(after, p.square, owner) > 0 &&
        danger(before, p.square, owner) === 0
    )
    .sort((a, b) => VALUE[b.type] - VALUE[a.type])[0];
};

// A piece of the mover's that was in danger, stayed put, and is now safe.
export const newlySafe = (move: Move, worth = 3) => {
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  return before
    .board()
    .flat()
    .flatMap((p) => (p && p.color === move.color ? [p] : []))
    .find(
      (p) =>
        VALUE[p.type] >= worth &&
        p.square !== move.from &&
        danger(before, p.square, move.color) > 0 &&
        danger(after, p.square, move.color) === 0
    );
};

export const castles = (m: Move) =>
  m.isKingsideCastle() || m.isQueensideCastle();

export const squaresApart = (a: Square, b: Square) =>
  Math.max(
    Math.abs(a.charCodeAt(0) - b.charCodeAt(0)),
    Math.abs(Number(a[1]) - Number(b[1]))
  );

export const pieces = (board: Chess) =>
  board
    .board()
    .flat()
    .flatMap((p) => (p ? [p] : []));

// No enemy pawn can stop or take this pawn on its way to the last row.
export const isPassed = (board: Chess, square: Square, color: Color) =>
  !pieces(board).some(
    (p) =>
      p.type === "p" &&
      p.color !== color &&
      Math.abs(p.square.charCodeAt(0) - square.charCodeAt(0)) <= 1 &&
      (color === "w"
        ? Number(p.square[1]) > Number(square[1])
        : Number(p.square[1]) < Number(square[1]))
  );

export const isEndgame = (board: Chess) =>
  pieces(board).filter((p) => !"pk".includes(p.type)).length <= 4 &&
  !pieces(board).some((p) => p.type === "q");

export const moveNumber = (move: Move) =>
  Number(move.before.split(" ")[5]) || 1;

export const isAlone = (board: Chess, color: Color) =>
  pieces(board).filter((p) => p.color === color).length === 1;

export const isOpenFile = (board: Chess, square: Square) =>
  !pieces(board).some((p) => p.type === "p" && p.square[0] === square[0]);

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// A move in plain words, to go after "I'd" or "to": "castle", "take the pawn
// on e5 with the knight".
export const toDo = (move: Move): string => {
  if (castles(move)) return "castle";
  if (move.promotion)
    return `make a new ${PIECE_NAME[move.promotion]} on ${move.to}`;
  const piece = PIECE_NAME[move.piece];
  if (move.captured)
    return `take the ${PIECE_NAME[move.captured]} on ${move.to} with the ${piece}`;
  return move.piece === "p"
    ? `push the pawn to ${move.to}`
    : `move the ${piece} to ${move.to}`;
};
