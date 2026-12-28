// Picks a move the way a person of a given rating does: usually a sensible
// one, sometimes a mistake that people at that level really make. It was
// learned from what players chose in real rated games: each legal move is
// described by a few numbers (how much it loses, whether it takes something,
// whether it leaves the piece hanging…), and data/humanMoves.json holds how
// much each one matters at each rating. See docs/CALIBRATION.md.
import { Chess, Color, PieceSymbol, Square } from "chess.js";
import weights from "@/data/humanMoves.json";
import { openings } from "@/data/openings";
import { pliesPlayed } from "@/lib/boardFacts";
import { getLineWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { LineEval } from "@/types/eval";

const VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};
const WON_CP = 1500;
// Quicker mates count for more, so a won game gets finished.
const mateCp = (mate: number) =>
  Math.sign(mate) * (WON_CP + 50 * Math.max(0, 10 - Math.abs(mate)));

const KNOWN_OPENINGS = new Set(openings.map((o) => o.fen));

export const FEATURES = [
  "loss", // win chance the move gives up
  "inaccuracy", // …at least 5, 10 and 20 points of it
  "mistake",
  "blunder",
  "cpLoss", // the same in centipawns, for positions already won or lost
  "capture",
  "gain", // what it wins if the piece can't be taken back
  "recapture",
  "check",
  "mate",
  "risk", // what can be taken for free or by something cheaper
  "rescue", // the piece was in danger and no longer is
  "castle",
  "develop",
  "centerPawn",
  "wingPawn",
  "pawn",
  "earlyQueen",
  "kingWalk",
  "forward",
  "samePiece", // moves the piece it moved last
  "undo", // moves it straight back
  "centralize",
  "promote",
  "opening", // reaches an opening that has a name
  "firstCenter", // opens with a center pawn: 1. e4, 1. d4 and the replies
] as const;

// What the piece on this square would lose if it were taken now.
export const danger = (board: Chess, square: Square, owner: Color): number => {
  const piece = board.get(square);
  if (!piece || piece.type === "k") return 0;
  const attackers = board.attackers(square, owner === "w" ? "b" : "w");
  if (!attackers.length) return 0;
  const cheapest = Math.min(
    ...attackers.map((s) => VALUE[board.get(s)!.type] || 100)
  );
  const defended = board.attackers(square, owner).length > 0;
  if (cheapest < VALUE[piece.type]) return VALUE[piece.type] - cheapest;
  return defended ? 0 : VALUE[piece.type];
};

const centerDistance = (square: Square) =>
  Math.max(
    Math.abs(square.charCodeAt(0) - "a".charCodeAt(0) - 3.5),
    Math.abs(Number(square[1]) - 4.5)
  );

const scoreFor = (line: LineEval, color: Color) => {
  const sign = color === "w" ? 1 : -1;
  const win = getLineWinPercentage(line);
  return {
    cp:
      sign *
      (line.mate
        ? mateCp(line.mate)
        : Math.max(-WON_CP, Math.min(WON_CP, line.cp ?? 0))),
    win: color === "w" ? win : 100 - win,
  };
};

export interface Candidate {
  uci: string;
  x: number[]; // one number per feature
}

// Every legal move the engine has scored, described in numbers.
// `lines` holds one engine line per legal move.
export const describeMoves = (game: Chess, lines: LineEval[]): Candidate[] => {
  const color = game.turn();
  const history = game.history({ verbose: true });
  const theirLast = history.at(-1);
  const myLast = history.at(-2);
  const ply = pliesPlayed(game);
  const queensOn = game
    .board()
    .flat()
    .filter((p) => p?.type === "q").length;

  const scored = new Map(lines.map((l) => [l.pv[0], scoreFor(l, color)]));
  const moves = game
    .moves({ verbose: true })
    .filter((m) => scored.has(m.lan) && (!m.promotion || m.promotion === "q"));
  if (!moves.length) return [];
  const bestWin = Math.max(...moves.map((m) => scored.get(m.lan)!.win));
  const bestCp = Math.max(...moves.map((m) => scored.get(m.lan)!.cp));

  return moves.map((m) => {
    const { win, cp } = scored.get(m.lan)!;
    const loss = bestWin - win;
    const after = new Chess(m.after);
    const taken = m.captured ? VALUE[m.captured] : 0;
    const risk = danger(after, m.to, color);
    const wasIn = danger(game, m.from, color);
    const homeRank = color === "w" ? "1" : "8";
    const file = m.to[0];
    const steps =
      (Number(m.to[1]) - Number(m.from[1])) * (color === "w" ? 1 : -1);
    const castles = m.isKingsideCastle() || m.isQueensideCastle();
    const on = (condition: boolean) => (condition ? 1 : 0);

    return {
      uci: m.lan,
      x: [
        Math.min(loss, 60) / 10,
        on(loss > 5),
        on(loss > 10),
        on(loss > 20),
        Math.log1p((bestCp - cp) / 100),
        on(!!m.captured),
        Math.max(0, taken - risk) / 3,
        on(!!m.captured && !!theirLast?.captured && theirLast.to === m.to),
        on(after.inCheck()),
        on(after.isCheckmate()),
        Math.max(0, risk - taken) / 3,
        on(wasIn > 0 && risk < wasIn),
        on(castles),
        on("nb".includes(m.piece) && m.from[1] === homeRank && ply < 24),
        on(
          m.piece === "p" &&
            "de".includes(file) &&
            "45".includes(m.to[1]) &&
            ply < 16
        ),
        on(m.piece === "p" && "abgh".includes(file) && ply < 30),
        on(m.piece === "p"),
        on(m.piece === "q" && !m.captured && ply < 20),
        on(m.piece === "k" && !castles && queensOn > 0),
        steps / 4,
        on(myLast?.to === m.from),
        on(myLast?.to === m.from && myLast?.from === m.to),
        (centerDistance(m.from) - centerDistance(m.to)) / 3,
        on(!!m.promotion),
        on(ply < 16 && KNOWN_OPENINGS.has(m.after.split(" ")[0])),
        on(ply < 2 && m.piece === "p" && "de".includes(file)),
      ],
    };
  });
};

// Over whole games, real players below 900 go wrong more often than the
// weights alone say, so lower ratings are stretched further down to match.
const stretched = (rating: number) =>
  rating < 900 ? 900 - 1.5 * (900 - rating) : rating;

// How much each feature matters at a rating (Chess.com rapid).
export const weightsAt = (rating: number): number[] => {
  const t = (stretched(rating) - weights.center) / weights.scale;
  return weights.base.map((b, i) => b + t * weights.slope[i]);
};

// How likely a player of this rating is to choose each move.
export const chances = (moves: Candidate[], w: number[]): number[] => {
  const scores = moves.map((m) => m.x.reduce((sum, x, i) => sum + x * w[i], 0));
  const top = Math.max(...scores);
  const odds = scores.map((s) => Math.exp(s - top));
  const total = odds.reduce((a, b) => a + b, 0);
  return odds.map((o) => o / total);
};

export const pickHumanMove = (
  game: Chess,
  lines: LineEval[],
  rating: number,
  random: () => number = Math.random
): string | undefined => {
  const moves = describeMoves(game, lines);
  const odds = chances(moves, weightsAt(rating));
  let left = random();
  const i = odds.findIndex((o) => (left -= o) <= 0);
  return moves[i === -1 ? moves.length - 1 : i]?.uci;
};
