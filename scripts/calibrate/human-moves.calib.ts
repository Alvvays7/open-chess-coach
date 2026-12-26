// Learns how much each feature of a move matters to players at each rating
// (src/lib/humanMoves.ts) from the positions in scored.json, and writes
// src/data/humanMoves.json. A fifth of the games is kept aside to check it.
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { it } from "vitest";
import { Candidate, chances, describeMoves, FEATURES } from "@/lib/humanMoves";

const CENTER = 1000;
const SCALE = 400;
const RIDGE = 2; // keeps features that are rarely seen from running away

interface Scored {
  game: string;
  ply: number;
  rating: number;
  played: string;
  lines: Record<string, number | string>;
}
interface Position {
  rating: number;
  moves: Candidate[];
  played: number;
  aside: boolean;
}

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));

const load = (): Position[] => {
  const games = new Map<string, string[]>(
    read("./moves.json").map((g: { id: string; moves: string }) => [
      g.id,
      g.moves.split(" "),
    ])
  );
  return (read("./scored.json") as Scored[]).flatMap((s) => {
    const game = new Chess();
    games.get(s.game)!.slice(0, s.ply).forEach((m) => game.move(m));
    const moves = describeMoves(
      game,
      Object.entries(s.lines).map(([uci, score]) => ({
        pv: [uci],
        depth: 8,
        multiPv: 1,
        ...(typeof score === "number"
          ? { cp: score }
          : { mate: Number(score.slice(1)) }),
      }))
    );
    const played = moves.findIndex((m) => m.uci === s.played);
    if (played === -1) return []; // an underpromotion
    const aside = [...s.game].reduce((h, c) => h + c.charCodeAt(0), 0) % 5 === 0;
    return [{ rating: s.rating, moves, played, aside }];
  });
};

const K = FEATURES.length;
const at = (theta: number[], rating: number) => {
  const t = (rating - CENTER) / SCALE;
  return FEATURES.map((_, i) => theta[i] + t * theta[K + i]);
};

const solve = (A: number[][], b: number[]) => {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++)
      if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--)
    x[r] = (M[r][n] - x.reduce((s, v, k) => (k > r ? s + v * M[r][k] : s), 0)) / M[r][r];
  return x;
};

// How badly the weights explain what was played (lower is better).
const misfit = (positions: Position[], theta: number[]) =>
  positions.reduce(
    (sum, { rating, moves, played }) =>
      sum - Math.log(chances(moves, at(theta, rating))[played] + 1e-300),
    (RIDGE / 2) * theta.reduce((s, v) => s + v * v, 0)
  );

// Conditional logit by Newton's method: at the best fit, the share of
// blunders, captures, checks… it predicts equals what the players did.
const fit = (positions: Position[]) => {
  let theta: number[] = new Array(2 * K).fill(0);
  let current = misfit(positions, theta);
  for (let step = 0; step < 30; step++) {
    const grad = theta.map((v) => -RIDGE * v);
    const hess = theta.map((_, i) => theta.map((_, j) => (i === j ? RIDGE : 0)));
    for (const { rating, moves, played } of positions) {
      const p = chances(moves, at(theta, rating));
      const mean = new Array(K).fill(0);
      moves.forEach((m, j) => m.x.forEach((x, i) => (mean[i] += p[j] * x)));
      const t = (rating - CENTER) / SCALE;
      const cov = mean.map(() => new Array(K).fill(0));
      moves.forEach((m, j) => {
        const d = m.x.map((x, i) => x - mean[i]);
        for (let a = 0; a < K; a++)
          if (d[a]) for (let b = 0; b < K; b++) cov[a][b] += p[j] * d[a] * d[b];
      });
      for (let a = 0; a < K; a++) {
        const g = moves[played].x[a] - mean[a];
        grad[a] += g;
        grad[K + a] += t * g;
        for (let b = 0; b < K; b++) {
          hess[a][b] += cov[a][b];
          hess[a][K + b] += t * cov[a][b];
          hess[K + a][b] += t * cov[a][b];
          hess[K + a][K + b] += t * t * cov[a][b];
        }
      }
    }
    const move = solve(hess, grad);
    // A full step can overshoot: shorten it until it helps.
    let size = 1;
    const stepped = () => theta.map((v, i) => v + size * move[i]);
    while (size > 1e-6 && !(misfit(positions, stepped()) < current)) size /= 2;
    if (size <= 1e-6) break;
    theta = stepped();
    current = misfit(positions, theta);
    if (Math.max(...move.map(Math.abs)) < 1e-4) break;
  }
  return theta;
};

it("learns how people choose their moves", () => {
  const positions = load();
  const learning = positions.filter((p) => !p.aside);
  const theta = fit(learning);
  console.log(`Learned from ${learning.length} positions`);

  const bands = [300, 500, 700, 900, 1100, 1300, 1500, 1700, 1900, 2100];
  const share = (i: number, set: Position[], predicted: boolean) =>
    set.reduce((sum, { rating, moves, played }) => {
      if (!predicted) return sum + moves[played].x[i];
      const p = chances(moves, at(theta, rating));
      return sum + moves.reduce((s, m, j) => s + p[j] * m.x[i], 0);
    }, 0) / set.length;
  const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
  const check = positions.filter((p) => p.aside);
  console.table(
    bands.map((band) => {
      const set = check.filter((p) => Math.abs(p.rating - band) <= 100);
      const row = (name: (typeof FEATURES)[number]) =>
        `${pct(share(FEATURES.indexOf(name), set, false))} / ${pct(share(FEATURES.indexOf(name), set, true))}`;
      return {
        rating: band,
        positions: set.length,
        "blunders real / ours": row("blunder"),
        mistakes: row("mistake"),
        checks: row("check"),
        captures: row("capture"),
        "same move": pct(
          set.reduce((s, p) => s + chances(p.moves, at(theta, p.rating))[p.played], 0) / set.length
        ),
      };
    })
  );
  const round = (x: number) => Math.round(x * 1000) / 1000;
  console.table(
    FEATURES.map((name, i) => ({
      name,
      at500: round(at(theta, 500)[i]),
      at1000: round(theta[i]),
      at1500: round(at(theta, 1500)[i]),
    }))
  );
  writeFileSync(
    new URL("../../src/data/humanMoves.json", import.meta.url),
    JSON.stringify({
      center: CENTER,
      scale: SCALE,
      base: theta.slice(0, K).map(round),
      slope: theta.slice(K).map(round),
    }, null, 2) + "\n"
  );
});
