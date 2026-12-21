// Collects real rated rapid games that Lichess's server has analysed, from
// players near the top of each Roadmap stage, so the stage goals can be set
// from how real players at that level actually play.
//
//   node scripts/calibrate/fetch-games.mjs
//
// Output: scripts/calibrate/games.json. Usernames are not saved: only each
// side's rating and the per-move evaluations.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { toLichessRapid } from "./ratings.mjs";

const OUT = new URL("./games.json", import.meta.url);
const UA = { "User-Agent": "open-chess-coach-calibration" };
const STAGE_TOPS = [800, 1100, 1400, 1700, 2000, 2200]; // chess.com rapid
const WINDOW = 100; // ± chess.com points around each stage's top
const WANT_PER_BAND = 160; // player-games
const GAMES_PER_USER = 4;
const MAX_REQUESTS = 900;

const bands = STAGE_TOPS.map((c) => ({
  c,
  lo: toLichessRapid(c - WINDOW),
  hi: toLichessRapid(c + WINDOW),
  n: 0,
}));
const bandOf = (lichess) => bands.find((b) => lichess >= b.lo && lichess < b.hi);
const allFull = () => bands.every((b) => b.n >= WANT_PER_BAND);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let requests = 0;
const get = async (url, accept = "application/x-ndjson") => {
  for (let attempt = 1; ; attempt++) {
    requests++;
    let res;
    try {
      res = await fetch(url, { headers: { ...UA, Accept: accept } });
    } catch (e) {
      // The network dropped: wait and try again, then give up on this one.
      if (attempt >= 5) return [];
      console.log(`Network error (${e.cause?.code ?? e.message}): retrying`);
      await sleep(15_000);
      continue;
    }
    if (res.status === 429) {
      console.log("Rate limited: waiting a minute");
      await sleep(65_000);
      continue;
    }
    if (!res.ok) return [];
    const text = await res.text();
    await sleep(1100); // one request at a time, gently
    return text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  }
};

// Seed players: everyone in recent rapid and classical arenas.
const queue = [];
const seen = new Set();
const enqueue = (username, lichessRating) => {
  const key = username.toLowerCase();
  if (seen.has(key)) return;
  const band = bandOf(lichessRating);
  if (!band || band.n >= WANT_PER_BAND) return;
  seen.add(key);
  queue.push({ username, band });
};

const tours = await (
  await fetch("https://lichess.org/api/tournament", { headers: UA })
).json();
const arenas = [...tours.started, ...tours.finished].filter((t) =>
  ["rapid", "classical"].includes(t.perf?.key)
);
for (const t of arenas) {
  const rows = await get(`https://lichess.org/api/tournament/${t.id}/results?nb=500`);
  for (const r of rows) enqueue(r.username, r.rating);
  console.log(`${t.fullName}: ${rows.length} players`);
}

// Resume from an earlier, unfinished run.
const games = new Map();
const save = () =>
  writeFileSync(
    OUT,
    JSON.stringify({
      created: new Date().toISOString().slice(0, 10),
      source: "Lichess rated rapid games with server analysis",
      games: [...games.values()],
    })
  );
if (existsSync(OUT))
  for (const g of JSON.parse(readFileSync(OUT, "utf8")).games) {
    games.set(g.id, g);
    for (const r of [g.white, g.black]) {
      const b = bandOf(r);
      if (b) b.n++;
    }
  }
const side = (g, c) => g.players[c];
while (queue.length && !allFull() && requests < MAX_REQUESTS) {
  // Fill the emptiest band first.
  queue.sort((a, b) => a.band.n - b.band.n);
  const { username, band } = queue.shift();
  if (band.n >= WANT_PER_BAND) continue;
  const rows = await get(
    `https://lichess.org/api/games/user/${encodeURIComponent(username)}?perfType=rapid&rated=true&analysed=true&evals=true&max=${GAMES_PER_USER}`
  );
  for (const g of rows) {
    // Opponents near the same rating feed the queue.
    for (const c of ["white", "black"]) {
      const p = side(g, c);
      if (p.user?.name && p.rating) enqueue(p.user.name, p.rating);
    }
    if (
      games.has(g.id) ||
      g.variant !== "standard" ||
      g.initialFen ||
      !g.analysis?.length ||
      side(g, "white").user?.title === "BOT" ||
      side(g, "black").user?.title === "BOT"
    )
      continue;
    const plies = g.moves.split(" ").length;
    if (plies < 10) continue;
    games.set(g.id, {
      id: g.id,
      status: g.status,
      winner: g.winner ?? null,
      plies,
      white: side(g, "white").rating,
      black: side(g, "black").rating,
      // White's view: centipawns, or mate in n.
      evals: g.analysis.map((a) =>
        a.mate !== undefined ? { mate: a.mate } : { cp: a.eval ?? 0 }
      ),
    });
    for (const c of ["white", "black"]) {
      const b = bandOf(side(g, c).rating);
      if (b) b.n++;
    }
  }
  if (requests % 25 === 0) {
    save();
    console.log(
      `${requests} requests, ${games.size} games: ` +
        bands.map((b) => `${b.c}:${b.n}`).join(" ")
    );
  }
}

save();
console.log(
  `Done: ${games.size} games after ${requests} requests. Player-games per stage top: ` +
    bands.map((b) => `${b.c} (Lichess ${b.lo}-${b.hi}): ${b.n}`).join(", ")
);
