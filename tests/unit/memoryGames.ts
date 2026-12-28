// Made-up games for the memory tests: what happened in each is written down
// here, so a test can check what the coach says against it on its own.
import { CoachError, CoachGameRecord, Result } from "@/lib/coachHistory";

export type Slip = "knight" | "bishop" | "queen" | "fork" | "trade";

// Real positions, with you as White and as Black.
const SLIPS: Record<
  Slip,
  Record<"w" | "b", [string, string, string, string]>
> = {
  knight: {
    w: [
      "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      "Nxe5",
      "Bb5",
      "hung-piece",
    ],
    b: [
      "rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 3 3",
      "Nxe4",
      "Nc6",
      "hung-piece",
    ],
  },
  bishop: {
    w: [
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      "Ba6",
      "Nf3",
      "hung-piece",
    ],
    b: [
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
      "Ba3",
      "Nc6",
      "hung-piece",
    ],
  },
  queen: {
    w: [
      "r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3",
      "Qxf7+",
      "Nf3",
      "hung-piece",
    ],
    b: [
      "rnb1kbnr/pppp1ppp/8/4p3/4P2q/2N5/PPPP1PPP/R1BQKBNR b KQkq - 3 3",
      "Qxf2+",
      "Nf6",
      "hung-piece",
    ],
  },
  fork: {
    w: ["4k3/8/8/8/1n6/8/7P/R3K3 w - - 0 1", "h4", "Kd2", "allowed-fork"],
    b: ["r3k3/7p/8/1N6/8/8/8/4K3 b - - 0 1", "h5", "Kd7", "allowed-fork"],
  },
  // An even trade that carries the same tag: nothing was left open.
  trade: {
    w: [
      "r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4",
      "Bxc6",
      "Ba4",
      "hung-piece",
    ],
    b: [
      "rnbqk1nr/pppp1ppp/8/4p3/1b2P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 4 3",
      "Bxc3",
      "Nc6",
      "hung-piece",
    ],
  },
};

export const slip = (kind: Slip, color: "w" | "b", ply: number): CoachError => {
  const [fenBefore, san, bestSan, tag] = SLIPS[kind][color];
  return {
    ply,
    moveNumber: Math.ceil(ply / 2),
    color,
    fenBefore,
    san,
    bestSan,
    tags: [tag],
    winLoss: 30,
    classification: "blunder",
    phase: "opening",
  } as unknown as CoachError;
};

export interface Played {
  n: number; // which game it is, for the moves
  at?: Date; // when; undefined: the game has no date
  result: Result;
  you?: "w" | "b";
  opponent?: string;
  slips?: Slip[];
  accuracy?: number;
  moves?: number; // half moves
  opening?: string;
  openingLoss?: number;
  savedAt?: number;
  dayOnly?: boolean;
}

const two = (n: number) => String(n).padStart(2, "0");

export const record = (g: Played): CoachGameRecord => {
  const you = g.you ?? "w";
  const opponent = g.opponent ?? `Hal${g.n}`;
  const slips = g.slips ?? [];
  const day =
    g.at &&
    `${g.at.getUTCFullYear()}.${two(g.at.getUTCMonth() + 1)}.${two(g.at.getUTCDate())}`;
  const time =
    g.at &&
    `${two(g.at.getUTCHours())}:${two(g.at.getUTCMinutes())}:${two(g.at.getUTCSeconds())}`;
  const headers = day
    ? g.dayOnly
      ? `[Date "${day}"]\n`
      : `[Date "${day}"]\n[UTCDate "${day}"]\n[UTCTime "${time}"]\n`
    : "";
  return {
    id: `game-${g.n}`,
    savedAt: g.savedAt ?? (g.at?.getTime() ?? 0) + 60_000,
    date: day,
    white: you === "w" ? "Gus" : opponent,
    black: you === "w" ? opponent : "Gus",
    student: you,
    result: g.result,
    accuracy: g.accuracy ?? 70,
    movesCount: g.moves ?? 60,
    opening: g.opening,
    blunders: slips.length,
    mistakes: 0,
    inaccuracies: 0,
    phaseLoss: { opening: g.openingLoss ?? 0, middlegame: 0, endgame: 0 },
    moments: slips.map((_, i) => ({ ply: 9 + 2 * i, winLoss: 30 })),
    errors: slips.map((s, i) =>
      slip(s, you, you === "w" ? 9 + 2 * i : 10 + 2 * i)
    ),
    pgn: `${headers}\n1. e4 e5 {game ${g.n}} 2. Nf3 Nc6 ${g.n}. Kh1`,
    confirmed: true,
  } as unknown as CoachGameRecord;
};
