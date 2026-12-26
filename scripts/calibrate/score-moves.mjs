// Scores every legal move in positions from moves.json with the app's engine,
// the same quick look the coach takes when he picks a beginner's move.
//
//   node scripts/calibrate/score-moves.mjs
//
// Output: scripts/calibrate/scored.json (not in git).
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { startEngine } from "./engine.mjs";
import { toChessComRapid } from "./ratings.mjs";

const ENGINES = 6;
const DEPTH = 8;
const WANT_PER_BAND = Number(process.env.PER_BAND ?? 700); // positions per 100 points of rating

const games = JSON.parse(readFileSync(new URL("./moves.json", import.meta.url), "utf8"));

// The same pseudo-random order every time, so a rerun picks the same positions.
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const jobs = [];
for (const g of games) {
  const chess = new Chess();
  const moves = g.moves.split(" ");
  moves.forEach((san, ply) => {
    const legal = chess.moves().length;
    const rating = toChessComRapid(ply % 2 === 0 ? g.white : g.black);
    const fen = chess.fen();
    const played = chess.move(san).lan;
    if (legal > 1 && legal <= 100)
      jobs.push({ game: g.id, ply, rating, fen, played, order: random() });
  });
}
const perBand = {};
const chosen = jobs
  .sort((a, b) => a.order - b.order)
  .filter((j) => {
    const band = Math.floor(j.rating / 100);
    perBand[band] = (perBand[band] ?? 0) + 1;
    return j.rating >= 200 && j.rating < 2300 && perBand[band] <= WANT_PER_BAND;
  });
console.log(`${jobs.length} positions, scoring ${chosen.length}`);

const scored = [];
let next = 0;
await Promise.all(
  Array.from({ length: ENGINES }, async () => {
    const engine = await startEngine();
    await engine.run(["setoption name MultiPV value 100", "isready"], "readyok");
    while (next < chosen.length) {
      const { game, ply, rating, fen, played } = chosen[next++];
      const out = await engine.run([`position fen ${fen}`, `go depth ${DEPTH}`], "bestmove");
      const sign = fen.split(" ")[1] === "w" ? 1 : -1;
      const lines = {};
      for (const l of out) {
        const m = l.match(/ multipv \d+ score (cp|mate) (-?\d+) .* pv (\S+)/);
        if (m) lines[m[3]] = m[1] === "cp" ? sign * m[2] : `#${sign * m[2]}`;
      }
      if (played in lines) scored.push({ game, ply, rating, played, lines });
      if (scored.length % 2000 === 0) console.log(`${scored.length} done`);
    }
    engine.quit();
  })
);
writeFileSync(new URL("./scored.json", import.meta.url), JSON.stringify(scored));
console.log(`Saved ${scored.length} positions`);
