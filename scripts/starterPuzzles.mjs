// Makes src/data/starterPuzzles.json, the ready-made puzzles in Practice, from
// Lichess's open database (CC0): https://database.lichess.org/#puzzles
//   node scripts/starterPuzzles.mjs lichess_db_puzzle.csv.zst
// The first 40 MB of that file are plenty.
import { Chess } from "chess.js";
import { createReadStream, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { constants, createZstdDecompress } from "node:zlib";

const PER_LEVEL = 32; // for each 100 rating points
const [FROM, TO] = [400, 2300];
const DRAW = "1ePgy"; // the engine says this one only draws
// Practice picks by the first six; the rest are for variety.
const KINDS =
  "mate fork hangingPiece quietMove defensiveMove long pin skewer discoveredAttack trappedPiece promotion deflection".split(
    " "
  );

const isLegal = (fen, moves) => {
  try {
    const game = new Chess(fen);
    moves.forEach((m) =>
      game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    );
    return true;
  } catch {
    return false;
  }
};

const levels = new Map();
const unzip = createReadStream(process.argv[2]).pipe(
  // (doesn't mind that only part of the file is here)
  createZstdDecompress({ finishFlush: constants.ZSTD_e_flush })
);
for await (const line of createInterface({ input: unzip })) {
  const [id, fen, uci, rating, spread, liked, plays, themes] = line.split(",");
  const moves = uci?.split(" ") ?? [];
  if (!themes || !(rating >= FROM && rating < TO)) continue;
  if (spread > 80 || liked < 92 || plays < 1000) continue;
  // Up to three moves of yours, and always for a win.
  if (moves.length > 6 || /equality/.test(themes) || id === DRAW) continue;
  const all = themes.split(" ");
  const kinds = KINDS.filter((k) => all.includes(k));
  const level = Math.floor(rating / 100);
  if (!levels.has(level)) levels.set(level, []);
  levels.get(level).push({ id, fen, moves, rating, kinds, plays: +plays });
}

const picked = [];
for (const [, puzzles] of [...levels].sort(([a], [b]) => a - b)) {
  puzzles.sort((a, b) => b.plays - a.plays);
  const mine = new Set();
  // One of each kind in turn, the most played first.
  for (let tried = 0; mine.size < PER_LEVEL && tried < PER_LEVEL; tried++)
    for (const kind of KINDS) {
      const next = puzzles.find(
        (p) => p.kinds.includes(kind) && !mine.has(p) && isLegal(p.fen, p.moves)
      );
      if (next && mine.size < PER_LEVEL) mine.add(next);
    }
  picked.push(...mine);
}
const rows = picked.map(
  (p) =>
    `"${[p.id, p.fen, p.moves.join(" "), p.rating, p.kinds.join(" ")].join(",")}"`
);
writeFileSync("src/data/starterPuzzles.json", `[\n${rows.join(",\n")}\n]\n`);
console.log(`${rows.length} puzzles`);
