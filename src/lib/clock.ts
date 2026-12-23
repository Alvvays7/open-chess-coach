// How a player uses their clock, from the [%clk] times Chess.com and Lichess
// write after every move. Pasted games often have none: then there's nothing
// to say, and the coach says nothing.
import type { CoachGameRecord } from "@/lib/coachHistory";
import { MoveClassification } from "@/types/enums";

export interface TimeControl {
  base: number; // seconds
  inc: number; // seconds added after each move
}

// "900+10", "180", "600+0". Daily games ("1/86400") and "-" have no clock to
// manage, so they give nothing.
export const parseTimeControl = (tc?: string): TimeControl | undefined => {
  const m = tc?.trim().match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return undefined;
  const base = Number(m[1]);
  if (!base) return undefined;
  return { base, inc: Number(m[2] ?? 0) };
};

const CLK = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g;

// The time left after each move, in seconds, in move order. Undefined unless
// every move has one: a partial list can't be lined up with the moves.
export const parseClocks = (
  pgn: string | undefined,
  plies: number
): number[] | undefined => {
  if (!pgn || !plies) return undefined;
  const moves = pgn.replace(/^\s*\[[^\]]*\]\s*$/gm, ""); // drop the headers
  const clocks = [...moves.matchAll(CLK)].map(
    ([, h, m, s]) => Number(h) * 3600 + Number(m) * 60 + Number(s)
  );
  return clocks.length === plies ? clocks : undefined;
};

export type Speed = "bullet" | "blitz" | "rapid";

export const SPEED_NAMES: Record<Speed, string> = {
  bullet: "Bullet",
  blitz: "Blitz",
  rapid: "Rapid",
};

// The sites' own split: the starting time plus 40 moves of increment. Rapid
// includes longer games here.
export const speedOf = (tc: TimeControl): Speed => {
  const est = tc.base + 40 * tc.inc;
  return est < 180 ? "bullet" : est < 600 ? "blitz" : "rapid";
};

export interface MoveTime {
  ply: number; // 1 = the game's first move
  spent: number; // seconds thought about it
  before: number; // seconds on the clock before it
}

// Seconds spent on each of one side's moves. Each side's first move is left
// out: Lichess doesn't run the clock for it, so it says nothing.
export const moveTimes = (
  clocks: number[],
  tc: TimeControl,
  color: "w" | "b",
  firstToMove: "w" | "b" = "w"
): MoveTime[] => {
  const out: MoveTime[] = [];
  let prev = tc.base;
  let first = true;
  clocks.forEach((left, i) => {
    const mover = (i % 2 === 0) === (firstToMove === "w") ? "w" : "b";
    if (mover !== color) return;
    if (!first)
      out.push({
        ply: i + 1,
        spent: Math.max(0, prev + tc.inc - left),
        before: prev,
      });
    first = false;
    prev = left;
  });
  return out;
};

const header = (pgn: string | undefined, name: string) =>
  pgn?.match(new RegExp(`\\[${name} "([^"]*)"\\]`))?.[1];

export interface GameTime {
  tc: TimeControl;
  moves: number; // the student's moves with a time
  usual: number; // their median time per move, in seconds
  fastLine: number; // a move under this was played quickly
  lowLine: number; // a clock under this is "low on time"
  longLine: number; // a move over this was a long think
  fastMoves: number;
  lowMoves: number;
  errors: (MoveTime & {
    fast: boolean;
    low: boolean;
    long: boolean;
    big: boolean;
  })[];
  endLeft: number; // share (0..1) of the starting time left at the end
  lostOnTime: boolean;
}

export const LONG_THINK: Record<Speed, number> = {
  bullet: Infinity,
  blitz: 15,
  rapid: 60,
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

// The student's clock use in one reviewed game, or undefined without times.
export const gameTime = (r: CoachGameRecord): GameTime | undefined => {
  const tc = parseTimeControl(r.timeControl ?? header(r.pgn, "TimeControl"));
  if (!tc) return undefined;
  const plies = r.movesCount;
  const clocks = parseClocks(r.pgn, plies);
  if (!clocks) return undefined;
  const fen = header(r.pgn, "FEN");
  const firstToMove = fen?.split(" ")[1] === "b" ? "b" : "w";
  const times = moveTimes(clocks, tc, r.student, firstToMove);
  if (times.length < 5) return undefined;

  const usual = median(times.map((t) => t.spent));
  // A third of their usual time, but at least 2 seconds: under that, it was
  // played on instinct.
  const fastLine = Math.max(2, usual / 3);
  // Under a tenth of the starting time is time trouble, and under 10 seconds
  // always is, except in the shortest games: in a 15-second game, 10 seconds
  // is most of it.
  const lowLine = Math.max(tc.base / 10, Math.min(10, tc.base / 5));
  // Three times their usual time, and at least a minute in rapid or 15
  // seconds in blitz (the coach says so). Bullet has no long thinks.
  const longLine = Math.max(3 * usual, LONG_THINK[speedOf(tc)]);
  const byPly = new Map(times.map((t) => [t.ply, t]));
  const errors = (r.errors ?? [])
    .map((e) => {
      const t = byPly.get(e.ply);
      return (
        t && {
          ...t,
          fast: t.spent < fastLine,
          low: t.before < lowLine,
          long: t.spent > longLine,
          big:
            e.classification === MoveClassification.Blunder ||
            e.classification === MoveClassification.Mistake,
        }
      );
    })
    .filter((e): e is NonNullable<typeof e> => !!e);

  const last = times.at(-1)!;
  const endLeft = Math.min(1, (last.before + tc.inc - last.spent) / tc.base);
  const termination = header(r.pgn, "Termination") ?? "";
  return {
    tc,
    moves: times.length,
    usual,
    fastLine,
    lowLine,
    longLine,
    fastMoves: times.filter((t) => t.spent < fastLine).length,
    lowMoves: times.filter((t) => t.before < lowLine).length,
    errors,
    endLeft: Math.max(0, endLeft),
    lostOnTime:
      r.result === "loss" && /on time|time forfeit/i.test(termination),
  };
};

export interface TimeSummary {
  speed: Speed;
  games: number; // reviewed games with clock times
  moves: number;
  errors: number;
  fastMoves: number;
  fastErrors: number;
  lowErrors: number;
  longErrors: number; // made right after a long think
  losses: number;
  lostOnTime: number;
  lostWithTimeLeft: number; // lost, not on time, with half the clock left
}

// One summary per speed with clock times, most games first: bullet and rapid
// call for different habits, so they're never mixed.
export const summarizeTime = (records: CoachGameRecord[]): TimeSummary[] => {
  const bySpeed = new Map<Speed, TimeSummary>();
  for (const r of records) {
    const g = gameTime(r);
    if (!g) continue;
    const speed = speedOf(g.tc);
    const s = bySpeed.get(speed) ?? emptySummary(speed);
    bySpeed.set(speed, s);
    s.games++;
    s.moves += g.moves;
    s.errors += g.errors.length;
    s.fastMoves += g.fastMoves;
    s.fastErrors += g.errors.filter((e) => e.fast).length;
    s.lowErrors += g.errors.filter((e) => e.low).length;
    s.longErrors += g.errors.filter((e) => e.long).length;
    if (r.result === "loss") {
      s.losses++;
      if (g.lostOnTime) s.lostOnTime++;
      else if (g.endLeft >= 0.5) s.lostWithTimeLeft++;
    }
  }
  return [...bySpeed.values()].sort((a, b) => b.games - a.games);
};

const emptySummary = (speed: Speed): TimeSummary => ({
  speed,
  games: 0,
  moves: 0,
  errors: 0,
  fastMoves: 0,
  fastErrors: 0,
  lowErrors: 0,
  longErrors: 0,
  losses: 0,
  lostOnTime: 0,
  lostWithTimeLeft: 0,
});

export interface TimeFinding {
  kind:
    | "flagged"
    | "low-time"
    | "rushed"
    | "long-thinks"
    | "unused-time"
    | "fine";
  text: string;
}

const games = (n: number) => `${n} game${n === 1 ? "" : "s"}`;
const of = (a: number, b: number) => `${a} of your ${b}`;

// What the clock says, worst first, in plain words. Only what the numbers
// clearly show: nothing from fewer than 3 games with times.
export const timeFindings = (s: TimeSummary): TimeFinding[] => {
  if (s.games < 3) return [];
  const out: TimeFinding[] = [];
  // In bullet nearly every move is quick, and that's the game: only running
  // out of time, and what it costs, are worth a word.
  const bullet = s.speed === "bullet";
  if (s.lostOnTime >= 2 || (s.lostOnTime >= 1 && s.lostOnTime >= s.losses / 3))
    out.push({
      kind: "flagged",
      text: `You lost ${games(s.lostOnTime)} on time. Save time early on simple moves, so you still have some when it gets hard.`,
    });
  if (s.lowErrors >= 3 && s.lowErrors >= s.errors * 0.4)
    out.push({
      kind: "low-time",
      text: `${of(s.lowErrors, s.errors)} mistakes came when you were low on time. Spend less time in the opening, so you aren't rushing at the end.`,
    });
  // Quick moves go wrong more often than the rest: a sign of moving on instinct.
  const slowMoves = s.moves - s.fastMoves;
  const fastRate = s.fastMoves ? s.fastErrors / s.fastMoves : 0;
  const slowRate = slowMoves ? (s.errors - s.fastErrors) / slowMoves : 0;
  if (
    !bullet &&
    s.fastErrors >= 3 &&
    s.fastErrors >= s.errors * 0.4 &&
    fastRate > slowRate * 1.5
  )
    out.push({
      kind: "rushed",
      text: `${of(s.fastErrors, s.errors)} mistakes came on moves you played quickly, in under a third of your usual time. Before you move, check what your opponent's last move threatens.`,
    });
  // Thinking long and still going wrong: speed isn't the problem, a missed
  // reply is. Long thinks come in hard positions, so no rate comparison here.
  if (!bullet && s.longErrors >= 3 && s.longErrors >= s.errors * 0.3)
    out.push({
      kind: "long-thinks",
      text: `${of(s.longErrors, s.errors)} mistakes came after you'd thought for over ${s.speed === "rapid" ? "a minute" : "15 seconds"}, so speed isn't the problem there. Before you play the move you settled on, look once more at your opponent's best reply.`,
    });
  if (!bullet && s.lostWithTimeLeft >= 2 && s.lostWithTimeLeft >= s.losses / 3)
    out.push({
      kind: "unused-time",
      text: `In ${of(s.lostWithTimeLeft, s.losses)} losses you still had over half your time left. Use it: on the big decisions, take ${s.speed === "rapid" ? "a minute" : "a few extra seconds"} to look for your opponent's best reply.`,
    });
  if (!out.length && s.errors >= 3)
    out.push({
      kind: "fine",
      text: bullet
        ? "No clear clock problem: you don't run out of time, and your mistakes don't come from time trouble."
        : "No clear clock problem: your mistakes don't come from rushing or from time trouble.",
    });
  return out;
};
