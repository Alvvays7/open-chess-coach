// Your own mistakes as puzzles (starters.ts has ready-made ones): every mistake or blunder from your counted games
// becomes a puzzle. Spaced repetition: solved puzzles come back later and
// later, missed ones come back soon. Stored on this device only.
import {
  CoachError,
  CoachGameRecord,
  loadHistory,
  loadLiveMistakes,
} from "@/lib/coachHistory";
import { isPattern, showsPattern } from "@/lib/patterns";
import { COACH_NAME } from "@/lib/playCoach";
import type { Starter } from "@/lib/starters";
import { Chess, Move } from "chess.js";

export interface Puzzle {
  id: string;
  recordId: string;
  opponent: string;
  error: CoachError;
  live?: boolean; // from a game against the coach
  pgn?: string; // the whole game, to show the move that led to the puzzle
  // A ready-made puzzle, not a mistake you made. It can take several moves:
  // `last` when this one ends it.
  starter?: Starter;
  last?: boolean;
}

interface SrsEntry {
  box: number; // 0 = just missed; higher = known better
  due: number; // timestamp
}

const SRS_KEY = "practice-srs";
const DAY = 24 * 60 * 60 * 1000;
const INTERVALS = [10 * 60 * 1000, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];

export const loadSrs = (): Record<string, SrsEntry> => {
  try {
    const v = JSON.parse(window.localStorage.getItem(SRS_KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

export const puzzlesFrom = (records: CoachGameRecord[]): Puzzle[] =>
  records.flatMap((r) =>
    (r.errors ?? [])
      .filter((e) => e.goodMoves.length > 0)
      .map((e) => ({
        id: `${r.id}:${e.ply}`,
        recordId: r.id,
        opponent: r.student === "w" ? r.black : r.white,
        error: e,
        pgn: r.pgn,
      }))
  );

// Every puzzle you have: from your reviewed games, and your games against the
// coach.
export const loadPuzzles = (): Puzzle[] => [
  ...puzzlesFrom(loadHistory()),
  ...loadLiveMistakes().flatMap((g) =>
    g.errors.map((e) => ({
      id: `${g.id}:${e.ply}`,
      recordId: g.id,
      opponent: COACH_NAME,
      error: e,
      live: true,
      pgn: g.pgn,
    }))
  ),
];

// Only one kind of puzzle: from the opening, or one pattern from the Coach
// page. Anything else means all of them.
export const focusOn = (puzzles: Puzzle[], focus: unknown): Puzzle[] => {
  if (focus === "opening")
    return puzzles.filter(
      ({ error }) => error.phase === "opening" || error.tags.includes("opening")
    );
  return isPattern(focus)
    ? puzzles.filter(({ error }) => showsPattern(error, focus))
    : puzzles;
};

// Puzzles to do now: missed or due ones first, then new ones, worst first.
export const duePuzzles = (puzzles: Puzzle[], now = Date.now()): Puzzle[] => {
  const srs = loadSrs();
  const due = puzzles
    .filter((p) => srs[p.id] && srs[p.id].due <= now)
    .sort((a, b) => srs[a.id].due - srs[b.id].due);
  const fresh = puzzles
    .filter((p) => !srs[p.id])
    .sort((a, b) => b.error.winLoss - a.error.winLoss);
  return [...due, ...fresh];
};

// When the soonest of these puzzles comes back, if none is due now.
export const nextDueAt = (puzzles: Puzzle[]): number | undefined => {
  const srs = loadSrs();
  const dues = puzzles.map((p) => srs[p.id]?.due).filter((d) => d) as number[];
  return dues.length ? Math.min(...dues) : undefined;
};

const LAST_BOX = INTERVALS.length - 1;
export const isLearned = (e: SrsEntry) => e.box === LAST_BOX;

// `once`: a puzzle that needn't come back if you solve it the first time.
export const recordAttempt = (id: string, solved: boolean, once = false) => {
  const srs = loadSrs();
  const box = !solved
    ? 0
    : once && !srs[id]
      ? LAST_BOX
      : Math.min((srs[id]?.box ?? 0) + 1, LAST_BOX);
  srs[id] = { box, due: Date.now() + INTERVALS[box] };
  try {
    window.localStorage.setItem(SRS_KEY, JSON.stringify(srs));
  } catch {
    // Storage is full: the answer still counts, it just isn't remembered.
  }
};

// The opponent's move just before the puzzle, to highlight on the board, if
// the game is there and that move really leads to the puzzle's position.
export const moveBefore = (puzzle: Puzzle): Move | undefined =>
  movesBefore(puzzle).at(-1);

// All the moves up to the puzzle, on the same terms.
export const movesBefore = ({ pgn, error }: Puzzle): Move[] => {
  if (!pgn || error.ply < 2) return [];
  try {
    const game = new Chess();
    game.loadPgn(pgn);
    const moves = game.history({ verbose: true }).slice(0, error.ply - 1);
    const board = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
    return moves.length === error.ply - 1 &&
      board(moves[moves.length - 1].after) === board(error.fenBefore)
      ? moves
      : [];
  } catch {
    return [];
  }
};
