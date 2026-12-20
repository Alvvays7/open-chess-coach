// Builds public/bench/dataset.json: Lichess games that Lichess's server
// Stockfish has already analysed (move judgments + player accuracy), plus a
// few famous brilliant moves. Player names are dropped; only ratings are kept.
//
//   node scripts/bench/fetch-dataset.mjs [gamesPerSource=10]
//
// The sources are the public Maia bots: their human opponents cover roughly
// 1100-2000, which is the range this app is for.
import { writeFileSync, mkdirSync } from "node:fs";

const PER_SOURCE = Number(process.argv[2] ?? 10);
const SOURCES = ["maia1", "maia5", "maia9"];
const JUDGMENT = { Inaccuracy: "inaccuracy", Mistake: "mistake", Blunder: "blunder" };

// Famous moves every good review should rate highly. ply is 1-based.
const BRILLIANT = [
  {
    name: "Morphy vs Duke & Count, Paris 1858 (16. Qb8+)",
    moves: "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#",
    plies: [31],
  },
  {
    name: "Réti vs Tartakower, Vienna 1910 (9. Qd8+)",
    moves: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#",
    plies: [17],
  },
  {
    name: "Ed. Lasker vs Thomas, London 1912 (11. Qxh7+)",
    moves: "d4 e6 Nf3 f5 Nc3 Nf6 Bg5 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+ Kxh7 Nxf6+ Kh6 Neg4+ Kg5 h4+ Kf4 g3+ Kf3 Be2+ Kg2 Rh2+ Kg1 Kd2#",
    plies: [21],
  },
  {
    name: "Byrne vs Fischer, New York 1956 (17... Be6)",
    moves: "Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6",
    plies: [34],
  },
];

const fetchGames = async (user) => {
  const url = `https://lichess.org/api/games/user/${user}?max=${PER_SOURCE * 3}&analysed=true&evals=true&accuracy=true&perfType=blitz,rapid,classical&rated=true`;
  const res = await fetch(url, {
    headers: { Accept: "application/x-ndjson", "User-Agent": "open-chess-coach-bench" },
  });
  if (!res.ok) throw new Error(`${user}: HTTP ${res.status}`);
  const lines = (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  return lines
    .filter(
      (g) =>
        g.variant === "standard" &&
        !g.initialFen &&
        g.analysis?.length >= 30 &&
        g.players.white.analysis?.accuracy != null &&
        g.players.black.analysis?.accuracy != null
    )
    .slice(0, PER_SOURCE)
    .map((g) => {
      const judgments = {};
      g.analysis.forEach((a, i) => {
        if (a.judgment) judgments[i + 1] = JUDGMENT[a.judgment.name];
      });
      const side = (c) => ({
        rating: g.players[c].rating,
        accuracy: g.players[c].analysis.accuracy,
        bot: !!g.players[c].user?.title && g.players[c].user.title === "BOT",
      });
      return {
        id: g.id,
        speed: g.speed,
        moves: g.moves,
        plyCount: g.analysis.length,
        white: side("white"),
        black: side("black"),
        judgments,
      };
    });
};

const games = [];
for (const user of SOURCES) {
  const got = await fetchGames(user);
  console.log(`${user}: ${got.length} games`);
  games.push(...got);
  await new Promise((r) => setTimeout(r, 1500)); // be polite to the API
}

mkdirSync("public/bench", { recursive: true });
writeFileSync(
  "public/bench/dataset.json",
  JSON.stringify({ created: new Date().toISOString().slice(0, 10), games, brilliant: BRILLIANT })
);
console.log(`Wrote ${games.length} games and ${BRILLIANT.length} brilliant moves.`);
