// Plays the coach against himself and against Stockfish's own weakened levels,
// to see how strong he really is and how often he goes wrong, next to real
// players' games measured the same way.
//
//   PAIRS="800-1000,1200-sf1320" REAL="800,1200" GAMES=60 \
//     npx vitest run --config scripts/calibrate/vitest.config.mts --silent=false play
//
// A plain number is the human-like player at that rating; "sf1320" is
// Stockfish set to that Elo.
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { it } from "vitest";
import { getEvaluateGameParams, uciMoveParams } from "@/lib/chess";
import { computeAccuracy } from "@/lib/engine/helpers/accuracy";
import { finishedEval, parseEvaluationResults } from "@/lib/engine/helpers/parseResults";
import { getLineWinPercentage, getPositionWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { pickHumanMove } from "@/lib/humanMoves";
import { PositionEval } from "@/types/eval";
// @ts-expect-error plain JavaScript helper
import { startEngine } from "./engine.mjs";
// @ts-expect-error plain JavaScript helper
import { toChessComRapid } from "./ratings.mjs";

const ENGINES = 6;
const PAIRS = (process.env.PAIRS ?? "").split(",").filter(Boolean).map((p) => p.split("-"));
const REAL = (process.env.REAL ?? "").split(",").filter(Boolean).map(Number);
const GAMES = Number(process.env.GAMES ?? 60);
const MAX_PLIES = 160;
// People resign lost games: stop once a side has been this far ahead this long.
const DECIDED = { winChance: 97, plies: 12 };

type Engine = { run: (c: string[], end: string) => Promise<string[]>; quit: () => void };

const pick = async (engine: Engine, game: Chess, player: string) => {
  const position = `position fen ${game.fen()}`;
  if (!player.startsWith("sf")) {
    const out = await engine.run(
      ["setoption name UCI_LimitStrength value false", "setoption name MultiPV value 100", position, "go depth 8"],
      "bestmove"
    );
    const { lines } = parseEvaluationResults(out, game.fen());
    return { move: pickHumanMove(game, lines, Number(player)), win: getLineWinPercentage(lines[0]) };
  }
  // Weak levels settle on their move within the first few steps of the
  // search, so a short one plays the same as the app's longer look.
  const out = await engine.run(
    ["setoption name UCI_LimitStrength value true", `setoption name UCI_Elo value ${player.slice(2)}`, "setoption name MultiPV value 4", position, "go depth 12"],
    "bestmove"
  );
  const { lines } = parseEvaluationResults(out, game.fen());
  return { move: out.at(-1)!.split(" ")[1], win: getLineWinPercentage(lines[0]) };
};

interface Side {
  accuracy: number;
  moves: number; // made while the game was still open (5% to 95% win chance)
  lost: number; // win chance given up on those moves
  blunders: number;
  mistakes: number;
}

// How the app would judge each side's moves, from a plain look at every position.
const measure = async (engine: Engine, game: Chess) => {
  await engine.run(["setoption name UCI_LimitStrength value false", "setoption name MultiPV value 1", "isready"], "readyok");
  const evals: PositionEval[] = [];
  for (const fen of getEvaluateGameParams(game).fens) {
    const at = new Chess(fen);
    evals.push(
      at.isCheckmate()
        ? finishedEval(at.turn())
        : at.isStalemate()
          ? finishedEval()
          : parseEvaluationResults(await engine.run([`position fen ${fen}`, "go depth 11"], "bestmove"), fen)
    );
  }
  const accuracy = computeAccuracy(evals);
  const win = evals.map(getPositionWinPercentage);
  const side = (first: number, acc: number): Side => {
    const losses = win
      .slice(1)
      .map((after, i) => ({ i, before: win[i], loss: i % 2 === 0 ? win[i] - after : after - win[i] }))
      .filter(({ i, before }) => i % 2 === first && before > 5 && before < 95)
      .map(({ loss }) => Math.max(0, loss));
    return {
      accuracy: acc,
      moves: losses.length,
      lost: losses.reduce((a, b) => a + b, 0),
      blunders: losses.filter((l) => l > 20).length,
      mistakes: losses.filter((l) => l > 10 && l <= 20).length,
    };
  };
  return { white: side(0, accuracy.white), black: side(1, accuracy.black), last: win.at(-1)!, plies: win.length - 1 };
};

const playGame = async (engine: Engine, white: string, black: string) => {
  const game = new Chess();
  let decided = 0;
  while (!game.isGameOver() && decided < DECIDED.plies && game.history().length < MAX_PLIES) {
    const { move, win } = await pick(engine, game, game.turn() === "w" ? white : black);
    decided = Math.max(win, 100 - win) > DECIDED.winChance ? decided + 1 : 0;
    game.move(uciMoveParams(move!));
  }
  const m = await measure(engine, game);
  const score = game.isCheckmate() ? (game.turn() === "b" ? 1 : 0) : game.isDraw() ? 0.5 : m.last > 75 ? 1 : m.last < 25 ? 0 : 0.5;
  return { ...m, score, pgn: game.pgn({ maxWidth: 0 }).split("\n").at(-1)! };
};

const mean = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
const describe = (sides: Side[]) => {
  const total = (k: keyof Side) => sides.reduce((s, x) => s + x[k], 0);
  const per = (k: keyof Side) => `${((100 * total(k)) / total("moves")).toFixed(1)}%`;
  return `${mean(sides.map((s) => s.accuracy)).toFixed(0)}, ${(total("lost") / total("moves")).toFixed(1)}, ${per("blunders")}, ${per("mistakes")}, ${mean(sides.map((s) => s.blunders)).toFixed(1)}`;
};
const COLUMN = "accuracy, lost per move, blunders, mistakes, blunders per game";

const onEveryEngine = async (work: (engine: Engine) => Promise<boolean>) =>
  Promise.all(
    Array.from({ length: ENGINES }, async () => {
      const engine: Engine = await startEngine();
      while (await work(engine));
      engine.quit();
    })
  );

it("measures real players", { timeout: 0 }, async () => {
  if (!REAL.length) return;
  const games = JSON.parse(readFileSync(new URL("./moves.json", import.meta.url), "utf8")) as { white: number; black: number; moves: string }[];
  const near = (lichess: number, band: number) => Math.abs(toChessComRapid(lichess) - band) <= 100;
  const jobs = REAL.flatMap((band) => games.filter((g) => near(g.white, band) || near(g.black, band)).slice(0, GAMES).map((g) => ({ band, g })));
  const sides = new Map<number, Side[]>(REAL.map((b) => [b, []]));
  const plies = new Map<number, number[]>(REAL.map((b) => [b, []]));
  await onEveryEngine(async (engine) => {
    const job = jobs.shift();
    if (!job) return false;
    const game = new Chess();
    job.g.moves.split(" ").forEach((m) => game.move(m));
    const m = await measure(engine, game);
    if (near(job.g.white, job.band)) sides.get(job.band)!.push(m.white);
    if (near(job.g.black, job.band)) sides.get(job.band)!.push(m.black);
    plies.get(job.band)!.push(m.plies);
    return true;
  });
  console.table(REAL.map((band) => ({ "real players": band, sides: sides.get(band)!.length, moves: Math.round(mean(plies.get(band)!) / 2), [COLUMN]: describe(sides.get(band)!) })));
});

it("plays the matches", { timeout: 0 }, async () => {
  const jobs = PAIRS.flatMap(([a, b]) => Array.from({ length: GAMES }, (_, i) => ({ a, b, swap: i % 2 === 1 })));
  const results: { a: string; b: string; score: number; plies: number; sides: Side[]; pgn: string }[] = [];
  await onEveryEngine(async (engine) => {
    const job = jobs.shift();
    if (!job) return false;
    const { a, b, swap } = job;
    const g = await playGame(engine, swap ? b : a, swap ? a : b);
    results.push({ a, b, plies: g.plies, pgn: g.pgn, score: swap ? 1 - g.score : g.score, sides: swap ? [g.black, g.white] : [g.white, g.black] });
    return true;
  });
  console.table(
    PAIRS.map(([a, b]) => {
      const set = results.filter((r) => r.a === a && r.b === b);
      const s = mean(set.map((r) => r.score));
      return {
        match: `${a} v ${b}`,
        games: set.length,
        "first scores": `${(100 * s).toFixed(0)}%`,
        "Elo ahead": Math.round(-400 * Math.log10(1 / Math.min(0.99, Math.max(0.01, s)) - 1)),
        moves: Math.round(mean(set.map((r) => r.plies)) / 2),
        [`first: ${COLUMN}`]: describe(set.map((r) => r.sides[0])),
        second: describe(set.map((r) => r.sides[1])),
      };
    })
  );
  if (process.env.SHOW) for (const r of results.slice(0, Number(process.env.SHOW))) console.log(`${r.a} v ${r.b}: ${r.pgn}\n`);
});
