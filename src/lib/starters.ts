// Ready-made puzzles from Lichess's open database, for when none of your own
// mistakes are due. They count toward the daily goal, but never as mistakes
// you made. Loaded only when Practice needs them.
import { uciMoveParams } from "@/lib/chess";
import { loadHistory } from "@/lib/coachHistory";
import { knownRating } from "@/lib/coachLevel";
import { findPatterns, PatternId } from "@/lib/patterns";
import { isLearned, loadSrs, Puzzle, recordAttempt } from "@/lib/practice";
import { Chess } from "chess.js";

export interface Starter {
  id: string; // "lichess:" and its id there
  fen: string; // one move early: the opponent's move comes first
  moves: string[]; // theirs, yours, theirs, yours…
  rating: number;
  kinds: string[]; // Lichess themes, only for picking: the coach never names them
}

// What to practice for each kind of mistake.
const KIND: Record<PatternId, string> = {
  "allowed-mate": "defensiveMove",
  "missed-mate": "mate",
  "hung-piece": "hangingPiece",
  "allowed-fork": "fork",
  "missed-material": "hangingPiece",
  "missed-fork": "fork",
  "threw-advantage": "defensiveMove",
  "missed-quiet": "quietMove",
  deep: "long",
};

export const readStarter = (row: string): Starter => {
  const [id, fen, moves, rating, kinds] = row.split(",");
  return {
    id: `lichess:${id}`,
    fen,
    moves: moves.split(" "),
    rating: Number(rating),
    kinds: kinds.split(" "),
  };
};

export const loadStarters = async (): Promise<Starter[]> =>
  (await import("@/data/starterPuzzles.json")).default.map(readStarter);

// How hard the puzzles should be, on Lichess's puzzle scale. It runs higher
// than Chess.com's, so a puzzle with your Chess.com rating is one you should
// usually solve.
const LEVEL_KEY = "starter-level";
const FIRST_LEVEL = 1000;

export const starterLevel = (): { level: number; known: boolean } => {
  const rating = knownRating();
  const known = rating !== undefined;
  try {
    const saved = JSON.parse(window.localStorage.getItem(LEVEL_KEY) || "null");
    // Once the app learns your rating, that beats a level found by trying.
    if (typeof saved?.level === "number" && (saved.known || !known))
      return { level: saved.level, known: !!saved.known };
  } catch {
    // Storage is blocked or broken: start over.
  }
  return { level: rating ?? FIRST_LEVEL, known };
};

export type StarterResult = "solved" | "helped" | "missed";

// Saves how it went, and makes the next ones a little harder or easier. A
// puzzle you've seen before says nothing new about your level.
export const recordStarter = (id: string, result: StarterResult) => {
  const { level, known } = starterLevel();
  const step = { solved: 30, helped: 0, missed: -60 }[result];
  if (!loadSrs()[id])
    try {
      window.localStorage.setItem(
        LEVEL_KEY,
        JSON.stringify({
          level: Math.min(2300, Math.max(500, level + step)),
          known,
        })
      );
    } catch {
      // Storage is full: the level stays where it was.
    }
  recordAttempt(id, result !== "missed", true);
};

// The next one: a missed one that's due, else a new one near your level.
// Every other puzzle is of a kind you often miss in your games.
export const pickStarter = (
  all: Starter[],
  { done, turn }: { done: string[]; turn: number }
): Starter | undefined => {
  const srs = loadSrs();
  const dueAt = (s: Starter) => srs[s.id]?.due ?? 0;
  const bySoonest = (a: Starter, b: Starter) => dueAt(a) - dueAt(b);
  const missed = all
    .filter((s) => srs[s.id] && !isLearned(srs[s.id]) && dueAt(s) <= Date.now())
    .sort(bySoonest);
  if (missed.length) return missed[0];

  const fresh = all.filter((s) => !srs[s.id] && !done.includes(s.id));
  if (!fresh.length) return [...all].sort(bySoonest)[0];
  const { level } = starterLevel();
  const off = (s: Starter) => Math.abs(s.rating - level);
  const kinds = findPatterns(loadHistory()).map((p) => KIND[p.id]);
  const often =
    turn % 2
      ? []
      : fresh.filter(
          (s) => off(s) <= 150 && s.kinds.some((k) => kinds.includes(k))
        );
  const near = (often.length ? often : fresh)
    .sort((a, b) => off(a) - off(b))
    .slice(0, 8);
  return near[Math.floor(Math.random() * near.length)];
};

// The puzzle at your first, second… move in it. The moves so far come along as
// a game, so the last one can be shown on the board.
export const starterPuzzle = (starter: Starter, step = 0): Puzzle => {
  const at = step * 2 + 1;
  const game = new Chess(starter.fen);
  starter.moves.slice(0, at).forEach((m) => game.move(uciMoveParams(m)));
  return {
    id: starter.id,
    recordId: "",
    opponent: game.turn() === "w" ? "Black" : "White",
    pgn: game.pgn(),
    starter,
    last: at + 2 > starter.moves.length,
    error: {
      ply: at + 1,
      label: "",
      san: "",
      fenBefore: game.fen(),
      color: game.turn(),
      phase: "middlegame",
      goodMoves: [starter.moves[at]],
      tags: starter.kinds.includes("mate") ? ["missed-mate"] : [],
      winLoss: 0,
    },
  };
};
