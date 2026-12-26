// Collects the games the coach learns to play like a person from: real rated
// rapid games on Lichess, with their moves. Starts from the games in
// games.json, then adds more by beginners.
//
//   node scripts/calibrate/fetch-moves.mjs
//
// Output: scripts/calibrate/moves.json (not in git). No usernames are saved.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const OUT = new URL("./moves.json", import.meta.url);
const KNOWN = new URL("./games.json", import.meta.url);
const HEADERS = {
  "User-Agent": "open-chess-coach-calibration",
  Accept: "application/x-ndjson",
};
// Lichess rapid ratings: about 250 to 1100 on Chess.com. Player-games wanted.
const BANDS = [850, 950, 1050, 1150, 1250, 1350, 1450].map((lo) => ({ lo, n: 0 }));
const WANT_PER_BAND = 70;
const GAMES_PER_USER = 6;
const MAX_REQUESTS = 120;

const bandOf = (rating) => BANDS.find((b) => rating >= b.lo && rating < b.lo + 100);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let requests = 0;
const get = async (path, options = {}) => {
  requests++;
  const res = await fetch(`https://lichess.org${path}`, { headers: HEADERS, ...options });
  if (res.status === 429) {
    console.log("Rate limited: waiting a minute");
    await sleep(65_000);
    return get(path, options);
  }
  const text = res.ok ? await res.text() : "";
  await sleep(1000); // one request at a time, gently
  return text.split("\n").filter(Boolean).map((line) => JSON.parse(line));
};

const games = new Map(
  existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")).map((g) => [g.id, g]) : []
);
const add = (g) => {
  const { white, black } = g.players;
  if (games.has(g.id) || g.variant !== "standard" || g.initialFen) return;
  if (white.user?.title === "BOT" || black.user?.title === "BOT") return;
  if (!white.rating || !black.rating || g.moves.split(" ").length < 10) return;
  games.set(g.id, {
    id: g.id,
    white: white.rating,
    black: black.rating,
    moves: g.moves,
  });
};

// The moves of the games already measured.
const known = JSON.parse(readFileSync(KNOWN, "utf8"))
  .games.filter((g) => !games.has(g.id))
  .map((g) => g.id);
for (let i = 0; i < known.length; i += 300)
  (
    await get("/api/games/export/_ids", {
      method: "POST",
      body: known.slice(i, i + 300).join(","),
    })
  ).forEach(add);
console.log(`${games.size} games so far`);

const count = () => {
  for (const b of BANDS) b.n = 0;
  for (const g of games.values())
    for (const r of [g.white, g.black]) {
      const b = bandOf(r);
      if (b) b.n++;
    }
};
count();

const queue = [];
const seen = new Set();
const enqueue = (name, rating) => {
  const band = bandOf(rating);
  if (!band || seen.has(name)) return;
  seen.add(name);
  queue.push({ name, band });
};
const tours = await (await fetch("https://lichess.org/api/tournament", { headers: { ...HEADERS, Accept: "application/json" } })).json();
const arenas = [...tours.started, ...tours.finished].filter((t) =>
  ["rapid", "blitz", "classical"].includes(t.perf?.key)
);
// Arenas with a rating cap first: that's where beginners play.
arenas.sort((a, b) => (a.maxRating?.rating ?? 9999) - (b.maxRating?.rating ?? 9999));
for (const t of arenas.slice(0, 12)) {
  const rows = await get(`/api/tournament/${t.id}/results?nb=600`);
  for (const r of rows) enqueue(r.username, r.rating);
  console.log(`${t.fullName}: ${rows.length} players, ${queue.length} in the queue`);
}

while (queue.length && requests < MAX_REQUESTS && BANDS.some((b) => b.n < WANT_PER_BAND)) {
  queue.sort((a, b) => a.band.n - b.band.n);
  const { name, band } = queue.shift();
  if (band.n >= WANT_PER_BAND) continue;
  const rows = await get(
    `/api/games/user/${encodeURIComponent(name)}?perfType=rapid&rated=true&max=${GAMES_PER_USER}`
  );
  for (const g of rows) {
    add(g);
    for (const p of [g.players.white, g.players.black])
      if (p.user?.name && p.rating) enqueue(p.user.name, p.rating);
  }
  count();
  if (requests % 20 === 0) {
    writeFileSync(OUT, JSON.stringify([...games.values()]));
    console.log(`${requests} requests, ${games.size} games: ${BANDS.map((b) => `${b.lo}:${b.n}`).join(" ")}`);
  }
}
writeFileSync(OUT, JSON.stringify([...games.values()]));
console.log(`Done: ${games.size} games. ${BANDS.map((b) => `${b.lo}:${b.n}`).join(" ")}`);
