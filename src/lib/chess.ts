import { APP_NAME, PGN_SITE } from "@/branding";
import { EvaluateGameParams, LineEval, PositionEval } from "@/types/eval";
import { Game, Player } from "@/types/game";
import { Chess, PieceSymbol, Square } from "chess.js";
import { getPositionWinPercentage } from "./engine/helpers/winPercentage";
import { Color } from "@/types/enums";
import { Piece } from "react-chessboard/dist/chessboard/types";

export const getEvaluateGameParams = (game: Chess): EvaluateGameParams => {
  const history = game.history({ verbose: true });

  const fens = history.map((move) => move.before);
  fens.push(history[history.length - 1].after);

  const uciMoves = history.map(
    (move) => move.from + move.to + (move.promotion || "")
  );

  return { fens, uciMoves };
};

export const getGameFromPgn = (pgn: string): Chess => {
  const game = new Chess();
  game.loadPgn(normalizePgn(pgn));
  fillInResult(game);

  return game;
};

// A game copied from an analysis board or typed by hand often says "*"
// (unknown result) even when its moves end in checkmate. Only endings the
// rules decide by themselves count; a repetition or 50 moves only gives a
// right to claim a draw, so those games stay as they are.
const fillInResult = (game: Chess) => {
  const result = game.getHeaders().Result;
  if (result && result !== "*") return;
  if (game.isCheckmate())
    game.setHeader("Result", game.turn() === "w" ? "0-1" : "1-0");
  else if (game.isStalemate() || game.isInsufficientMaterial())
    game.setHeader("Result", "1/2-1/2");
};

const FIGURINES: Record<string, string> = {
  "♔": "K",
  "♚": "K",
  "♕": "Q",
  "♛": "Q",
  "♖": "R",
  "♜": "R",
  "♗": "B",
  "♝": "B",
  "♘": "N",
  "♞": "N",
  "♙": "",
  "♟": "",
};

// Ways people write moves that chess.js doesn't read: castling with zeros
// (0-0), piece symbols copied from a move list (♘f3), an "e.p." after an en
// passant capture, and dashes a word processor made long (1–0). Only the
// moves are touched, never the [Header "…"] lines.
export const normalizePgn = (pgn: string): string => {
  const text = pgn.replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length && /^\s*(\[.*\])?\s*$/.test(lines[i])) i++;
  const moves = lines
    .slice(i)
    .join("\n")
    .replace(/[♔♚♕♛♖♜♗♝♘♞♙♟]/g, (c) => FIGURINES[c])
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/½-½/g, "1/2-1/2")
    .replace(/(^|[\s.])0-0-0(?=[+#!?\s)]|$)/g, "$1O-O-O")
    .replace(/(^|[\s.])0-0(?=[+#!?\s)]|$)/g, "$1O-O")
    .replace(/\s*e\.p\.?(?=[+#!?\s)]|$)/g, "")
    // Older files write mate as "++"
    .replace(/([a-hNBRQK1-8O])\+\+(?=[!?\s)]|$)/g, "$1#");
  const headers = lines
    .slice(0, i)
    .map((l) =>
      /^\s*\[Result\s/.test(l) ? l.replace(/[\u2010-\u2015\u2212]/g, "-") : l
    );
  return [...headers, moves].join("\n");
};

export const formatGameToDatabase = (game: Chess): Omit<Game, "id"> => {
  const headers: Record<string, string | undefined> = game.getHeaders();

  return {
    pgn: game.pgn(),
    event: headers.Event,
    site: headers.Site,
    date: headers.Date,
    round: headers.Round ?? "?",
    white: {
      name: headers.White || "White",
      rating: headers.WhiteElo ? Number(headers.WhiteElo) : undefined,
    },
    black: {
      name: headers.Black || "Black",
      rating: headers.BlackElo ? Number(headers.BlackElo) : undefined,
    },
    result: headers.Result,
    termination: headers.Termination,
    timeControl: headers.TimeControl,
  };
};

export const getGameToSave = (game: Chess, board: Chess): Chess => {
  if (game.history().length) return game;
  return setGameHeaders(board);
};

export const setGameHeaders = (
  game: Chess,
  params: { white?: Player; black?: Player; resigned?: Color } = {}
): Chess => {
  game.setHeader("Event", `${APP_NAME} Game`);
  game.setHeader("Site", PGN_SITE);
  game.setHeader(
    "Date",
    new Date().toISOString().split("T")[0].replace(/-/g, ".")
  );

  const { white, black, resigned } = params;

  const whiteHeader = game.getHeaders().White;
  const blackHeader = game.getHeaders().Black;
  const whiteName =
    white?.name || (whiteHeader !== "?" ? whiteHeader : "White");
  const blackName =
    black?.name || (blackHeader !== "?" ? blackHeader : "Black");

  game.setHeader("White", whiteName);
  game.setHeader("Black", blackName);

  if (white?.rating) game.setHeader("WhiteElo", `${white.rating}`);
  if (black?.rating) game.setHeader("BlackElo", `${black.rating}`);

  if (resigned) {
    game.setHeader("Result", resigned === "w" ? "0-1" : "1-0");
    game.setHeader(
      "Termination",
      `${resigned === "w" ? blackName : whiteName} won by resignation`
    );
  }

  if (!game.isGameOver()) return game;

  if (game.isCheckmate()) {
    game.setHeader("Result", game.turn() === "w" ? "0-1" : "1-0");
    game.setHeader(
      "Termination",
      `${game.turn() === "w" ? blackName : whiteName} won by checkmate`
    );
  }

  if (game.isInsufficientMaterial()) {
    game.setHeader("Result", "1/2-1/2");
    game.setHeader("Termination", "Draw by insufficient material");
  }

  if (game.isStalemate()) {
    game.setHeader("Result", "1/2-1/2");
    game.setHeader("Termination", "Draw by stalemate");
  }

  if (game.isThreefoldRepetition()) {
    game.setHeader("Result", "1/2-1/2");
    game.setHeader("Termination", "Draw by threefold repetition");
  }

  return game;
};

export const moveLineUciToSan = (
  fen: string
): ((moveUci: string) => string) => {
  const game = new Chess(fen);

  return (moveUci: string): string => {
    try {
      const move = game.move(uciMoveParams(moveUci));
      return move.san;
    } catch {
      return moveUci;
    }
  };
};

export const getEvaluationBarValue = (
  position: PositionEval
): { whiteBarPercentage: number; label: string } => {
  const whiteBarPercentage = getPositionWinPercentage(position);
  const bestLine = position.lines[0];

  if (bestLine.mate && !bestLine.pv.length) {
    return { label: bestLine.mate > 0 ? "1-0" : "0-1", whiteBarPercentage };
  }

  if (bestLine.mate) {
    return { label: `M${Math.abs(bestLine.mate)}`, whiteBarPercentage };
  }

  const cp = bestLine.cp;
  if (!cp) return { whiteBarPercentage, label: "0.0" };

  const pEval = Math.abs(cp) / 100;
  let label = pEval.toFixed(1);

  if (label.toString().length > 3) {
    label = pEval.toFixed(0);
  }

  return { whiteBarPercentage, label };
};

// The game is a draw by rule at fens[i]: the position came up for the third
// time, the 50-move rule ran out, or no one can checkmate. The engine sees one
// position at a time, not the moves before it, so it can't tell by itself.
export type DrawRule = "repetition" | "fifty" | "material";
export const isDrawByRuleAt = (fens: string[], i: number): DrawRule | null => {
  const key = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
  const here = key(fens[i]);
  let seen = 0;
  for (let j = 0; j <= i; j++) if (key(fens[j]) === here) seen++;
  if (seen >= 3) return "repetition";
  if (Number(fens[i].split(" ")[4]) >= 100) return "fifty";
  return new Chess(fens[i]).isInsufficientMaterial() ? "material" : null;
};

export const getIsStalemate = (fen: string): boolean => {
  const game = new Chess(fen);
  return game.isStalemate();
};

export const getWhoIsCheckmated = (fen: string): "w" | "b" | null => {
  const game = new Chess(fen);
  if (!game.isCheckmate()) return null;
  return game.turn();
};

export const uciMoveParams = (
  uciMove: string
): {
  from: Square;
  to: Square;
  promotion?: string | undefined;
} => ({
  from: uciMove.slice(0, 2) as Square,
  to: uciMove.slice(2, 4) as Square,
  promotion: uciMove.slice(4, 5) || undefined,
});

export const isSimplePieceRecapture = (
  fen: string,
  uciMoves: [string, string]
): boolean => {
  const game = new Chess(fen);
  const moves = uciMoves.map((uciMove) => uciMoveParams(uciMove));

  if (moves[0].to !== moves[1].to) return false;

  const piece = game.get(moves[0].to);
  if (piece) return true;

  return false;
};

export const getIsPieceSacrifice = (
  fen: string,
  playedMove: string,
  bestLinePvToPlay: string[]
): boolean => {
  if (!bestLinePvToPlay.length) return false;

  const game = new Chess(fen);
  const whiteToPlay = game.turn() === "w";
  const startingMaterialDifference = getMaterialDifference(fen);

  let moves = [playedMove, ...bestLinePvToPlay];
  if (moves.length % 2 === 1) {
    moves = moves.slice(0, -1);
  }
  let nonCapturingMovesTemp = 1;

  const capturedPieces: { w: PieceSymbol[]; b: PieceSymbol[] } = {
    w: [],
    b: [],
  };
  for (const move of moves) {
    try {
      const fullMove = game.move(uciMoveParams(move));
      if (fullMove.captured) {
        capturedPieces[fullMove.color].push(fullMove.captured);
        nonCapturingMovesTemp = 1;
      } else {
        nonCapturingMovesTemp--;
        if (nonCapturingMovesTemp < 0) break;
      }
    } catch (e) {
      console.error(e);
      return false;
    }
  }

  for (const p of capturedPieces["w"].slice(0)) {
    if (capturedPieces["b"].includes(p)) {
      capturedPieces["b"].splice(capturedPieces["b"].indexOf(p), 1);
      capturedPieces["w"].splice(capturedPieces["w"].indexOf(p), 1);
    }
  }

  if (
    Math.abs(capturedPieces["w"].length - capturedPieces["b"].length) <= 1 &&
    capturedPieces["w"].concat(capturedPieces["b"]).every((p) => p === "p")
  ) {
    return false;
  }

  const endingMaterialDifference = getMaterialDifference(game.fen());

  const materialDiff = endingMaterialDifference - startingMaterialDifference;
  const materialDiffPlayerRelative = whiteToPlay ? materialDiff : -materialDiff;

  return materialDiffPlayerRelative < 0;
};

// A piece left for the taking: after the move, the opponent can win one of
// the mover's pieces outright (it's undefended, or the taker is worth less).
// The engine's best reply may decline it because taking loses, like Fischer's
// 17...Be6 leaving the queen on b6, so the line alone doesn't show the
// sacrifice. Trades (the move itself took as much) don't count.
const OFFER_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};
export const getIsPieceOffered = (fen: string, playedMove: string): boolean => {
  let game: Chess;
  let played;
  try {
    game = new Chess(fen);
    played = game.move(uciMoveParams(playedMove));
  } catch {
    return false;
  }
  if (game.isGameOver()) return false;
  const tookValue = played.captured ? OFFER_VALUE[played.captured] : 0;

  for (const capture of game.moves({ verbose: true })) {
    if (!capture.captured) continue;
    const value = OFFER_VALUE[capture.captured];
    if (value < 3 || value - tookValue < 2) continue;
    const after = new Chess(game.fen());
    try {
      after.move({
        from: capture.from,
        to: capture.to,
        promotion: capture.promotion,
      });
    } catch {
      continue;
    }
    // What the mover can take straight back. If it's about as much (the
    // rook was attacked, but taking it lets the mover take one too), it's a
    // trade, not a sacrifice.
    const replies = after.moves({ verbose: true });
    const retake = replies.some((m) => m.to === capture.to && !!m.captured);
    const taker = OFFER_VALUE[capture.piece] || 0;
    if (taker >= value && retake) continue; // not won: it's defended
    const back = Math.max(
      0,
      ...replies.map((m) => (m.captured ? OFFER_VALUE[m.captured] : 0))
    );
    if (back + 2 <= value) return true;
  }
  return false;
};

export const getMaterialDifference = (fen: string): number => {
  const game = new Chess(fen);
  const board = game.board().flat();

  return board.reduce((acc, square) => {
    if (!square) return acc;
    const piece = square.type;

    if (square.color === "w") {
      return acc + getPieceValue(piece);
    }

    return acc - getPieceValue(piece);
  }, 0);
};

const getPieceValue = (piece: PieceSymbol): number => {
  switch (piece) {
    case "p":
      return 1;
    case "n":
      return 3;
    case "b":
      return 3;
    case "r":
      return 5;
    case "q":
      return 9;
    default:
      return 0;
  }
};

export const getCapturedPieces = (
  fen: string,
  color: Color
): {
  piece: string;
  count: number;
}[] => {
  const capturedPieces =
    color === Color.White
      ? [
          { piece: "p", count: 8 },
          { piece: "b", count: 2 },
          { piece: "n", count: 2 },
          { piece: "r", count: 2 },
          { piece: "q", count: 1 },
        ]
      : [
          { piece: "P", count: 8 },
          { piece: "B", count: 2 },
          { piece: "N", count: 2 },
          { piece: "R", count: 2 },
          { piece: "Q", count: 1 },
        ];

  const fenPiecePlacement = fen.split(" ")[0];

  return capturedPieces.map(({ piece, count }) => {
    const piecesLeftCount = fenPiecePlacement.match(
      new RegExp(piece, "g")
    )?.length;
    const newPiece = pieceFenToSymbol[piece] ?? piece;

    return {
      piece: newPiece,
      count: Math.max(0, count - (piecesLeftCount ?? 0)),
    };
  });
};

const pieceFenToSymbol: Record<string, Piece | undefined> = {
  p: "bP",
  b: "bB",
  n: "bN",
  r: "bR",
  q: "bQ",
  k: "bK",
  P: "wP",
  B: "wB",
  N: "wN",
  R: "wR",
  Q: "wQ",
  K: "wK",
};

export const getLineEvalLabel = (
  line: Pick<LineEval, "cp" | "mate">
): string => {
  if (line.cp !== undefined) {
    return `${line.cp > 0 ? "+" : ""}${(line.cp / 100).toFixed(2)}`;
  }

  if (line.mate) {
    return `${line.mate > 0 ? "+" : "-"}M${Math.abs(line.mate)}`;
  }

  return "?";
};

export const formatUciPv = (fen: string, uciMoves: string[]): string[] => {
  const castlingRights = fen.split(" ")[2];

  let canWhiteCastleKingSide = castlingRights.includes("K");
  let canWhiteCastleQueenSide = castlingRights.includes("Q");
  let canBlackCastleKingSide = castlingRights.includes("k");
  let canBlackCastleQueenSide = castlingRights.includes("q");

  return uciMoves.map((uci) => {
    if (uci === "e1h1" && canWhiteCastleKingSide) {
      canWhiteCastleKingSide = false;
      return "e1g1";
    }
    if (uci === "e1a1" && canWhiteCastleQueenSide) {
      canWhiteCastleQueenSide = false;
      return "e1c1";
    }

    if (uci === "e8h8" && canBlackCastleKingSide) {
      canBlackCastleKingSide = false;
      return "e8g8";
    }
    if (uci === "e8a8" && canBlackCastleQueenSide) {
      canBlackCastleQueenSide = false;
      return "e8c8";
    }

    return uci;
  });
};

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// True for a game that began from a set-up position (an endgame drill, a
// puzzle), not the normal starting position.
export const startsFromSetup = (game: Chess): boolean => {
  const fen = game.getHeaders().FEN;
  return !!fen && fen.trim() !== START_FEN;
};
