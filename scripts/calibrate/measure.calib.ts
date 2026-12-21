// Measures the collected games with the app's own rules: the same win-chance
// formula, accuracy and error lines (inaccuracy 5, mistake 10, blunder 20
// win-% points) and the same "missed chance" rule as the coach. Writes
// scripts/calibrate/results.json and prints one table per stage top.
import { readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { computeAccuracy } from "@/lib/engine/helpers/accuracy";
import { getPositionWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { PositionEval } from "@/types/eval";
// @ts-expect-error plain JavaScript helper
import { toChessComRapid, toLichessRapid } from "./ratings.mjs";

interface Game {
  id: string;
  status: string;
  winner: "white" | "black" | null;
  plies: number;
  white: number;
  black: number;
  evals: ({ cp: number } | { mate: number })[];
}

const STAGE_TOPS = [800, 1100, 1400, 1700, 2000, 2200];
const WINDOW = 100;

const pos = (e: { cp?: number; mate?: number }): PositionEval => ({
  lines: [{ pv: [], depth: 0, multiPv: 1, ...e }],
});

interface SideResult {
  chessCom: number;
  accuracy: number;
  blunders: number;
  mistakes: number;
  missedChances: number;
}

const measure = (g: Game): SideResult[] => {
  // Position 0 is the start (about +0.2); then one per move, White's view.
  const positions = [pos({ cp: 20 }), ...g.evals.map(pos)];
  // Lichess has no evaluation for a checkmated final position.
  if (g.status === "mate" && positions.length === g.plies)
    positions.push(pos({ mate: g.winner === "white" ? 1 : -1 }));
  const win = positions.map(getPositionWinPercentage);
  const acc = computeAccuracy(positions);

  // Win-% each move lost for its mover, and its basic label.
  const moves = win.slice(1).map((after, i) => {
    const color = i % 2 === 0 ? "w" : "b";
    const diff = (after - win[i]) * (color === "w" ? 1 : -1);
    return {
      color,
      loss: Math.max(0, -diff),
      label: diff < -20 ? "blunder" : diff < -10 ? "mistake" : diff < -5 ? "inaccuracy" : "ok",
    };
  });

  return (["w", "b"] as const).map((c) => {
    const mine = moves.filter((m) => m.color === c);
    // The coach's rule: the opponent's mistake or blunder, then my reply
    // lost 10+ points of it back (at most 3 per game).
    const missed = moves
      .map((m, i) => ({ m, reply: moves[i + 1] }))
      .filter(
        ({ m, reply }) =>
          m.color !== c &&
          (m.label === "mistake" || m.label === "blunder") &&
          reply &&
          reply.loss >= 10
      )
      .slice(0, 3).length;
    return {
      chessCom: toChessComRapid(c === "w" ? g.white : g.black),
      accuracy: c === "w" ? acc.white : acc.black,
      blunders: mine.filter((m) => m.label === "blunder").length,
      mistakes: mine.filter((m) => m.label === "mistake").length,
      missedChances: missed,
    };
  });
};

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = (x: number) => Math.round(x * 10) / 10;

it("measures the games", () => {
  const data = JSON.parse(
    readFileSync(new URL("./games.json", import.meta.url), "utf8")
  );
  const sides = (data.games as Game[]).flatMap(measure);
  const metrics = ["accuracy", "blunders", "mistakes", "missedChances"] as const;

  const stages = STAGE_TOPS.map((top) => {
    const s = sides.filter((x) => Math.abs(x.chessCom - top) <= WINDOW);
    const row: Record<string, unknown> = {
      stageTop: top,
      lichess: [toLichessRapid(top - WINDOW), toLichessRapid(top + WINDOW)],
      playerGames: s.length,
    };
    for (const k of metrics) {
      const xs = s.map((x) => x[k]);
      row[k] = { mean: r1(mean(xs)), p25: r1(pct(xs, 0.25)), median: r1(pct(xs, 0.5)), p75: r1(pct(xs, 0.75)) };
    }
    return row;
  });

  writeFileSync(
    new URL("./results.json", import.meta.url),
    JSON.stringify({ measured: new Date().toISOString().slice(0, 10), games: data.games.length, created: data.created, stages }, null, 1)
  );
  console.log(`${data.games.length} games, ${sides.length} player-games`);
  console.table(
    stages.map((s) => {
      const f = (k: string) => {
        const v = s[k] as { mean: number; median: number; p25: number; p75: number };
        return `${v.mean} (${v.p25}–${v.p75})`;
      };
      return {
        "chess.com": `${s.stageTop}±${WINDOW}`,
        n: s.playerGames,
        accuracy: f("accuracy"),
        blunders: f("blunders"),
        mistakes: f("mistakes"),
        missed: f("missedChances"),
      };
    })
  );
});
