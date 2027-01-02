// Plain facts about a move, read off the board: what it attacks, saves or
// forks. Everything the coach says is built from these and the engine's lines.
import { Chess, Color, Move, PieceSymbol, Square } from "chess.js";
import { uciMoveParams } from "@/lib/chess";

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

const flip = (c: Color): Color => (c === "w" ? "b" : "w");

// What `taker` wins by capturing on `square` now, when the other side takes
// back whenever that pays. Only captures that are really allowed count, so a
// pinned piece neither attacks nor protects.
const gain = (board: Chess, square: Square, taker: Color): number => {
  const target = board.get(square);
  if (!target) return 0;
  const attackers = board
    .attackers(square, taker)
    .map((from) => ({ from, piece: board.get(from)! }))
    .sort((a, b) => VALUE[a.piece.type] - VALUE[b.piece.type]);

  for (const { from, piece } of attackers) {
    const promotes = piece.type === "p" && "18".includes(square[1]);
    board.remove(from);
    board.remove(square);
    board.put(promotes ? { type: "q", color: taker } : piece, square);
    const king =
      piece.type === "k"
        ? square
        : board.findPiece({ type: "k", color: taker })[0];
    const allowed = !king || !board.isAttacked(king, flip(taker));
    const wins = allowed
      ? VALUE[target.type] +
        (promotes ? VALUE.q - VALUE.p : 0) -
        gain(board, square, flip(taker))
      : 0;
    board.remove(square);
    board.put(target, square);
    board.put(piece, from);
    if (allowed) return Math.max(0, wins);
  }
  return 0;
};

// What the owner of the piece on `square` loses if it's taken there now, in
// pawns: 0 when it's safe, or when taking it only trades like for like.
export const atRisk = (board: Chess, square: Square): number => {
  const piece = board.get(square);
  if (!piece || piece.type === "k") return 0;
  if (!board.isAttacked(square, flip(piece.color))) return 0;
  return gain(
    new Chess(board.fen(), { skipValidation: true }),
    square,
    flip(piece.color)
  );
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

// A fork that works: the piece that attacks them all can't just be taken.
export const safeFork = (move: Move): PieceSymbol[] => {
  const targets = forkTargets(move.after, move.to);
  return targets.length > 1 && atRisk(new Chess(move.after), move.to) === 0
    ? targets
    : [];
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

// Material `color` wins (or loses, below 0) along a line of moves, counted at
// its last quiet moment, so a trade half-done doesn't count. Undefined when
// the line stops in the middle of one.
export const settledGain = (
  fen: string,
  line: string[],
  color: Color,
  max = 8
): number | undefined => {
  const start = materialOf(fen, color);
  const game = new Chess(fen);
  let gain: number | undefined;
  let last: Move | undefined;
  let played = 0;
  for (const uci of line.slice(0, max)) {
    try {
      last = game.move(uciMoveParams(uci));
    } catch {
      break;
    }
    played++;
    if (!last.captured && !last.promotion && !last.san.includes("+"))
      gain = materialOf(game.fen(), color) - start;
  }
  // The engine's line ran out: settled if nothing can take back.
  const square = last?.to;
  if (
    last &&
    played < max &&
    !game.moves({ verbose: true }).some((m) => m.to === square)
  )
    return materialOf(game.fen(), color) - start;
  return gain;
};

// The moved piece is taken straight away, for something worth much less: the
// queen for a knight, or a rook for a pawn.
export const getIsGivenUp = (fen: string, uci: string, reply?: string) => {
  if (!reply || reply.slice(2, 4) !== uci.slice(2, 4)) return false;
  try {
    const move = new Chess(fen).move(uciMoveParams(uci));
    const got = move.captured ? VALUE[move.captured] : 0;
    return VALUE[move.piece] - got >= 2;
  } catch {
    return false;
  }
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
        atRisk(after, p.square) > 0 &&
        atRisk(before, p.square) === 0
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
        atRisk(before, p.square) > 0 &&
        atRisk(after, p.square) === 0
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

// How many moves both sides have made. Counted from the move number, because a
// game can start from a position in the middle.
export const pliesPlayed = (game: Chess) =>
  (game.moveNumber() - 1) * 2 + (game.turn() === "b" ? 1 : 0);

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
