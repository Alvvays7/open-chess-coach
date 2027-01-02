// On-device history of reviewed games, used by the Coach page. Stored in localStorage only.
import { Chess, DEFAULT_POSITION } from "chess.js";
import { askToKeepData } from "@/lib/browserLimits";
import { GameEval, LineEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import {
  buildGameReport,
  formatMoveLabel,
  Phase,
  ReportMove,
} from "@/lib/gameReport";
import { getMistakeTags, isGoodRetry, punishDepth } from "@/lib/commentary";
import {
  convertRating,
  POOL_LABELS,
  isUltraBullet,
  poolForGame,
  RatingPool,
} from "@/lib/ratingScale";

export interface CoachMoment {
  label: string; // e.g. "12. bxc3"
  classification?: MoveClassification;
  phase: Phase;
  fenBefore: string;
  bestSan?: string;
  bestLine: string;
  winLoss: number;
}

// One of the student's mistakes, kept for the roadmap and for practice.
export interface CoachError {
  ply: number; // position index after the move: open the review here
  label: string; // e.g. "12. bxc3"
  san: string;
  fenBefore: string;
  color: "w" | "b";
  classification?: MoveClassification;
  phase: Phase;
  bestSan?: string;
  goodMoves: string[]; // uci moves that count as a correct answer
  tags: string[]; // MistakeTag values plus "opening" / "endgame"
  winLoss: number;
  // How many opponent moves the punishment took (see punishDepth); 0 for a
  // positional mistake. Missing in games reviewed before it was kept.
  depth?: number;
}

export interface CoachGameRecord {
  id: string;
  savedAt: number;
  date?: string; // game date from PGN
  white: string;
  black: string;
  student: "w" | "b";
  result: "win" | "loss" | "draw" | "unknown";
  studentRating?: number;
  opponentRating?: number;
  timeControl?: string;
  opening?: string;
  accuracy: number;
  opponentAccuracy: number;
  movesCount: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  missedChances: number;
  phaseLoss: Record<Phase, number>;
  moments: CoachMoment[]; // worst 3
  errors?: CoachError[]; // the student's mistakes, blunders and costly inaccuracies
  pgn?: string;
  confirmed?: boolean; // the student said this is their game (older auto-saved records lack it)
  // Missing depths were looked for and couldn't be worked out (no saved
  // analysis): don't look again. Reviewing the game again fills them in.
  depthsTried?: boolean;
}

export interface CoachPlan {
  createdAt: number;
  gamesCount: number;
  text: string;
}

const HISTORY_KEY = "coach-history";
const PLAN_KEY = "coach-plan";
const GOAL_KEY = "coach-goal";
const GOAL_POOL_KEY = "coach-goal-pool"; // which site and speed the goal is on
const MY_NAMES_KEY = "coach-my-names";
const MAX_RECORDS = 300;

const read = <T>(key: string, fallback: T): T => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) =>
  window.localStorage.setItem(key, JSON.stringify(value));

export const HISTORY_EVENT = "coach-history-changed";
const notify = () => window.dispatchEvent(new Event(HISTORY_EVENT));

// Only games the student marked as their own. Older versions saved every
// analyzed game automatically; those records are ignored.
export const loadHistory = (): CoachGameRecord[] =>
  read<CoachGameRecord[]>(HISTORY_KEY, []).filter((r) => r.confirmed);

export const findRecord = (id: string): CoachGameRecord | undefined =>
  loadHistory().find((r) => r.id === id);

// Player names the student has said are theirs, so their next games are
// counted automatically.
export const loadMyNames = (): string[] => read<string[]>(MY_NAMES_KEY, []);
export const addMyName = (name?: string) => {
  const n = name?.trim();
  if (!n || n === "?" || n === "White" || n === "Black") return;
  const names = loadMyNames();
  if (!names.some((x) => x.toLowerCase() === n.toLowerCase()))
    write(MY_NAMES_KEY, [...names, n]);
};
export const forgetMyNames = () => window.localStorage.removeItem(MY_NAMES_KEY);

// Which of two players is you, if only one of them is.
const sideWhere = (
  white: string,
  black: string,
  isMe: (n: string) => boolean
) => {
  const w = isMe(white.trim());
  return w === isMe(black.trim()) ? undefined : w ? "w" : "b";
};

// The side one of your names played.
export const mySideOf = (white = "", black = ""): "w" | "b" | undefined => {
  const names = loadMyNames().map((n) => n.toLowerCase());
  return sideWhere(white, black, (n) => names.includes(n.toLowerCase()));
};

export const mySideIn = (game: Chess) =>
  mySideOf(game.getHeaders().White, game.getHeaders().Black);

// A game played here against the engine names you "You". It's yours, but it
// only counts in your stats if you add it.
export const youSideOf = (white = "", black = ""): "w" | "b" | undefined =>
  sideWhere(white, black, (n) => n === "You");

export const youSideIn = (game: Chess) =>
  youSideOf(game.getHeaders().White, game.getHeaders().Black);

// Your own side is at the bottom of the board, when it's known.
export const isWhiteAtBottom = (game: Chess, otherwise = true) => {
  const side = youSideIn(game) ?? mySideIn(game);
  return side ? side === "w" : otherwise;
};

export const loadPlan = (): CoachPlan | null =>
  read<CoachPlan | null>(PLAN_KEY, null);
export const savePlan = (plan: CoachPlan) => write(PLAN_KEY, plan);

export const loadGoal = (): number | null =>
  read<number | null>(GOAL_KEY, null);
export const saveGoal = (goal: number, pool?: RatingPool) => {
  write(GOAL_KEY, goal);
  if (pool) write(GOAL_POOL_KEY, pool);
};
// Older goals have no site saved: undefined, and callers assume your
// current rating's site, since the goal box sat next to it.
export const loadGoalPool = (): RatingPool | undefined => {
  const p = read<string | null>(GOAL_POOL_KEY, null);
  return p && p in POOL_LABELS ? (p as RatingPool) : undefined;
};

// Games you said not to count ("Don't count it"). They stay out even when
// a player uses one of your names, until you add them back yourself.
const EXCLUDED_KEY = "coach-excluded";
export const isExcluded = (id: string) =>
  read<string[]>(EXCLUDED_KEY, []).includes(id);

export const removeRecord = (id: string) => {
  write(
    HISTORY_KEY,
    loadHistory().filter((r) => r.id !== id)
  );
  write(
    EXCLUDED_KEY,
    [id, ...read<string[]>(EXCLUDED_KEY, []).filter((x) => x !== id)].slice(
      0,
      500
    )
  );
  notify();
};

// You marked the game as yours: it counts again.
export const includeRecord = (record: CoachGameRecord) => {
  write(
    EXCLUDED_KEY,
    read<string[]>(EXCLUDED_KEY, []).filter((x) => x !== record.id)
  );
  upsertRecord(record);
};

// Mistakes from live games against the coach. They're for Practice only: those
// games stay out of your history, and so out of your stats.
export interface LiveMistakes {
  id: string;
  student: "w" | "b";
  errors: CoachError[];
  pgn: string;
}
const LIVE_KEY = "coach-puzzles";
const MAX_LIVE = 100;

export const loadLiveMistakes = () => read<LiveMistakes[]>(LIVE_KEY, []);

export const saveLiveMistakes = (game: LiveMistakes) => {
  const others = loadLiveMistakes().filter((g) => g.id !== game.id);
  write(LIVE_KEY, [...others, game].slice(-MAX_LIVE));
  askToKeepData();
  notify();
};

// What he has already said about earlier games, and how your games against him
// went (memory.ts).
export const SAID_KEY = "coach-said";
export const PLAYED_KEY = "coach-played";

export const clearHistory = () => {
  window.localStorage.removeItem(HISTORY_KEY);
  window.localStorage.removeItem(LIVE_KEY);
  window.localStorage.removeItem(EXCLUDED_KEY);
  window.localStorage.removeItem(PLAN_KEY);
  window.localStorage.removeItem(SAID_KEY);
  window.localStorage.removeItem(PLAYED_KEY);
  notify();
};

// Small stable hash so the same game is stored once.
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export const getGameId = (game: Chess): string => {
  const h = game.getHeaders();
  // A game from a set-up position: the same moves can come from another one.
  // Other games keep the id they always had.
  const start = h.FEN && h.FEN !== DEFAULT_POSITION ? `|${h.FEN}` : "";
  return hash(
    `${h.White}|${h.Black}|${h.Date}|${h.UTCTime ?? ""}|${game.history().join(" ")}${start}`
  );
};

export type Result = "win" | "loss" | "draw";

// How a game ended for one side, when it has ended.
export const resultFor = (
  result: string | undefined,
  side: "w" | "b"
): Result | undefined => {
  if (result === "1/2-1/2") return "draw";
  if (result === "1-0") return side === "w" ? "win" : "loss";
  if (result === "0-1") return side === "b" ? "win" : "loss";
  return undefined;
};

// A mistake, with what Practice needs to turn it into a puzzle.
export const toCoachError = (
  m: Omit<ReportMove, "evalBefore" | "evalAfter" | "bestLine">,
  uci: string,
  linesBefore: LineEval[],
  lineAfter?: LineEval
): CoachError => {
  const { fenBefore } = m;
  const tags: string[] = getMistakeTags({
    fenBefore,
    uci,
    linesBefore,
    lineAfter,
  });
  if (m.phase !== "middlegame") tags.push(m.phase);
  return {
    ply: m.idx,
    label: formatMoveLabel(m),
    san: m.san,
    fenBefore,
    color: m.color,
    classification: m.classification,
    phase: m.phase,
    bestSan: m.bestSan,
    goodMoves: linesBefore
      .map((l) => l.pv[0])
      .filter((u) => u && u !== uci && isGoodRetry(u, linesBefore, m.color)),
    tags,
    winLoss: Math.round(m.winLoss),
    depth: punishDepth({ fenBefore, uci, lineAfter }),
  };
};

export const buildRecord = (
  game: Chess,
  gameEval: GameEval,
  student: "w" | "b"
): CoachGameRecord => {
  const report = buildGameReport(game, gameEval, student);
  const h = game.getHeaders();
  const counts = report.counts[student];
  const opening = [...gameEval.positions]
    .reverse()
    .find((p) => p.opening)?.opening;
  const num = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : undefined);
  const history = game.history({ verbose: true });

  const errors: CoachError[] = report.moves
    .filter(
      (m) =>
        m.color === student &&
        (m.classification === MoveClassification.Mistake ||
          m.classification === MoveClassification.Blunder ||
          // costly inaccuracies are worth practicing too
          (m.classification === MoveClassification.Inaccuracy &&
            m.winLoss >= 6))
    )
    .sort((a, b) => b.winLoss - a.winLoss)
    .slice(0, 10)
    .map((m) =>
      toCoachError(
        m,
        history[m.idx - 1]?.lan ?? "",
        gameEval.positions[m.idx - 1]?.lines ?? [],
        gameEval.positions[m.idx]?.lines[0]
      )
    );

  return {
    id: getGameId(game),
    savedAt: Date.now(),
    date: h.Date && !h.Date.includes("?") ? h.Date : undefined,
    white: h.White && h.White !== "?" ? h.White : "White",
    black: h.Black && h.Black !== "?" ? h.Black : "Black",
    student,
    result: resultFor(h.Result, student) ?? "unknown",
    studentRating: num(student === "w" ? h.WhiteElo : h.BlackElo),
    opponentRating: num(student === "w" ? h.BlackElo : h.WhiteElo),
    timeControl: h.TimeControl,
    opening,
    accuracy:
      student === "w" ? gameEval.accuracy.white : gameEval.accuracy.black,
    opponentAccuracy:
      student === "w" ? gameEval.accuracy.black : gameEval.accuracy.white,
    movesCount: report.moves.length,
    blunders: counts[MoveClassification.Blunder] ?? 0,
    mistakes: counts[MoveClassification.Mistake] ?? 0,
    inaccuracies: counts[MoveClassification.Inaccuracy] ?? 0,
    missedChances: report.missedChances.length,
    phaseLoss: report.phaseLoss,
    errors,
    pgn: game.pgn(),
    moments: report.keyMoments.slice(0, 3).map((m) => ({
      label: formatMoveLabel(m),
      classification: m.classification,
      phase: m.phase,
      fenBefore: m.fenBefore,
      bestSan: m.bestSan,
      bestLine: m.bestLine,
      winLoss: Math.round(m.winLoss),
    })),
  };
};

export const upsertRecord = (record: CoachGameRecord) => {
  const all = loadHistory();
  const before = all.find((r) => r.id === record.id);
  const others = all.filter((r) => r.id !== record.id);
  // Reopening a game keeps its place in the charts (savedAt = first saved,
  // or when it was played for games from your accounts).
  const savedAt = before
    ? Math.min(before.savedAt, record.savedAt)
    : record.savedAt;
  write(
    HISTORY_KEY,
    [...others, { ...record, savedAt, confirmed: true }].slice(-MAX_RECORDS)
  );
  askToKeepData();
  notify();
};

// Games reviewed before the coach kept how deep each punishment was get it
// from their saved analysis, when this browser still has one. Returns how
// many games got it.
export const fillMissingDepths = async (
  getEval: (id: string) => Promise<GameEval | undefined>
): Promise<number> => {
  const all = read<CoachGameRecord[]>(HISTORY_KEY, []);
  const found = new Map<string, CoachGameRecord["errors"]>();
  const gaveUp = new Set<string>();
  for (const r of all) {
    if (
      !r.confirmed ||
      !r.pgn ||
      r.depthsTried ||
      !r.errors?.some((e) => e.depth === undefined)
    )
      continue;
    const gameEval = await getEval(r.id);
    let history;
    try {
      const g = new Chess();
      g.loadPgn(r.pgn);
      history = g.history({ verbose: true });
    } catch {
      history = undefined;
    }
    if (
      !gameEval ||
      !history ||
      gameEval.positions.length !== history.length + 1
    ) {
      gaveUp.add(r.id);
      continue;
    }
    const moves = history;
    const errors = r.errors.map((e) => {
      if (e.depth !== undefined) return e;
      const mv = moves[e.ply - 1];
      if (!mv) return e;
      return {
        ...e,
        depth: punishDepth({
          fenBefore: e.fenBefore,
          uci: mv.from + mv.to + (mv.promotion ?? ""),
          lineAfter: gameEval.positions[e.ply]?.lines[0],
        }),
      };
    });
    found.set(r.id, errors);
  }
  if (!found.size && !gaveUp.size) return 0;
  // Read again: a game may have been added or removed while this ran.
  const now = read<CoachGameRecord[]>(HISTORY_KEY, []);
  let filled = 0;
  let marked = 0;
  for (const r of now) {
    if (gaveUp.has(r.id) && !r.depthsTried) {
      r.depthsTried = true;
      marked++;
    }
    const errors = found.get(r.id);
    if (!errors || r.errors?.length !== errors.length) continue;
    r.errors = errors;
    filled++;
  }
  if (filled || marked) write(HISTORY_KEY, now);
  // Only new depths change what the page shows.
  if (filled) notify();
  return filled;
};

// ---------- aggregate stats ----------

export interface CoachStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  accuracy: number;
  recentAccuracy: number; // last 5
  earlierAccuracy?: number; // before the last 5
  blundersPerGame: number;
  mistakesPerGame: number;
  inaccuraciesPerGame: number;
  missedChancesPerGame: number;
  phaseShare: Record<Phase, number>; // share (0..1) of all win-% given away
  weakestPhase: Phase;
  rating?: number; // most recent known rating, as the site shows it
  ratingPool?: RatingPool; // where that rating is from (site and speed)
  roadmapRating?: number; // the same rating on the Roadmap's scale
  ratingPlayedAt?: number; // when that game was played
  openings: { name: string; games: number; score: number; accuracy: number }[];
}

export const header = (pgn: string | undefined, name: string) =>
  pgn?.match(new RegExp(`\\[${name} "([^"]*)"\\]`))?.[1];

// When a game was played (ms), from its PGN: Lichess and Chess.com both give
// UTCDate and UTCTime. Falls back to the game's date.
export const playedOn = (r: CoachGameRecord): number | undefined => {
  const date = header(r.pgn, "UTCDate") ?? header(r.pgn, "Date") ?? r.date;
  const d = date?.match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
  if (!d) return undefined;
  const t = (header(r.pgn, "UTCTime") ?? "").match(/^(\d{2}):(\d{2}):(\d{2})/);
  return Date.UTC(
    +d[1],
    +d[2] - 1,
    +d[3],
    t ? +t[1] : 12,
    t ? +t[2] : 0,
    t ? +t[3] : 0
  );
};

// Or when it was reviewed, so a pasted game without a date counts as recent.
export const playedAt = (r: CoachGameRecord): number =>
  playedOn(r) ?? r.savedAt;

// Oldest played first; games played at the same moment by review order.
export const sortByPlayed = (records: CoachGameRecord[]) => {
  const at = new Map(records.map((r) => [r, playedAt(r)]));
  return [...records].sort(
    (a, b) => at.get(a)! - at.get(b)! || a.savedAt - b.savedAt
  );
};

// Your most recent rating, where it's from, and where that puts you on the
// Roadmap (a Lichess 1500 is about a Chess.com rapid 1100).
const latestRating = (sorted: CoachGameRecord[]) => {
  // UltraBullet has its own rating, with no way to compare: skip those.
  const r = [...sorted]
    .reverse()
    .find(
      (x) =>
        x.studentRating &&
        !isUltraBullet(
          header(x.pgn, "Site"),
          x.timeControl ?? header(x.pgn, "TimeControl")
        )
    );
  if (!r?.studentRating) return {};
  const ratingPool = poolForGame(
    header(r.pgn, "Site"),
    r.timeControl ?? header(r.pgn, "TimeControl")
  );
  return {
    rating: r.studentRating,
    ratingPool,
    roadmapRating: convertRating(r.studentRating, ratingPool),
    ratingPlayedAt: playedAt(r),
  };
};

const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

export const computeStats = (records: CoachGameRecord[]): CoachStats | null => {
  if (!records.length) return null;
  const sorted = sortByPlayed(records);
  const recent = sorted.slice(-5);
  const earlier = sorted.slice(0, -5);

  const phaseTotal: Record<Phase, number> = {
    opening: 0,
    middlegame: 0,
    endgame: 0,
  };
  for (const r of records)
    for (const p of Object.keys(phaseTotal) as Phase[])
      phaseTotal[p] += r.phaseLoss[p];
  const total =
    phaseTotal.opening + phaseTotal.middlegame + phaseTotal.endgame || 1;
  const phaseShare = {
    opening: phaseTotal.opening / total,
    middlegame: phaseTotal.middlegame / total,
    endgame: phaseTotal.endgame / total,
  };
  const weakestPhase = (Object.keys(phaseShare) as Phase[]).reduce((a, b) =>
    phaseShare[a] >= phaseShare[b] ? a : b
  );

  const byOpening = new Map<string, CoachGameRecord[]>();
  for (const r of records) {
    if (!r.opening) continue;
    const name = r.opening.split(":")[0];
    byOpening.set(name, [...(byOpening.get(name) ?? []), r]);
  }
  const openings = [...byOpening.entries()]
    .map(([name, rs]) => ({
      name,
      games: rs.length,
      score: avg(
        rs.map((r) => (r.result === "win" ? 1 : r.result === "draw" ? 0.5 : 0))
      ),
      accuracy: avg(rs.map((r) => r.accuracy)),
    }))
    .sort((a, b) => b.games - a.games)
    .slice(0, 6);

  return {
    games: records.length,
    wins: records.filter((r) => r.result === "win").length,
    losses: records.filter((r) => r.result === "loss").length,
    draws: records.filter((r) => r.result === "draw").length,
    accuracy: avg(records.map((r) => r.accuracy)),
    recentAccuracy: avg(recent.map((r) => r.accuracy)),
    earlierAccuracy: earlier.length
      ? avg(earlier.map((r) => r.accuracy))
      : undefined,
    blundersPerGame: avg(records.map((r) => r.blunders)),
    mistakesPerGame: avg(records.map((r) => r.mistakes)),
    inaccuraciesPerGame: avg(records.map((r) => r.inaccuracies)),
    missedChancesPerGame: avg(records.map((r) => r.missedChances)),
    phaseShare,
    weakestPhase,
    ...latestRating(sorted),
    openings,
  };
};
