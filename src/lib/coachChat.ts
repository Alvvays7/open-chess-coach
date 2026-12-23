// The AI chat on the Coach page. The AI gets a short summary of facts from
// Stockfish's review of the student's games and only puts them into words:
// it never sees opponents' names, and every move it may mention is listed
// with an id ("M3") that the page turns into a link to that move.
import {
  CoachGameRecord,
  CoachStats,
  playedAt,
  sortByPlayed,
} from "@/lib/coachHistory";
import {
  gameTime,
  parseTimeControl,
  speedOf,
  summarizeTime,
} from "@/lib/clock";
import { TAG_NAMES, MistakeTag } from "@/lib/commentary";
import { findPatterns } from "@/lib/patterns";

export interface ChatMove {
  recordId: string;
  ply: number;
  label: string; // "23. Nc3"
  opponent: string; // shown on the page only, never sent
}

export interface CoachProfile {
  text: string;
  moves: Record<string, ChatMove>; // by id: "M1"
}

const MAX_GAMES = 20;
const MAX_MOVES = 15;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export interface ProfileInput {
  records: CoachGameRecord[];
  stats: CoachStats;
  rating?: number;
  goal?: number;
  ratingSite?: string; // "Chess.com rapid"
}

export const buildCoachProfile = (p: ProfileInput): CoachProfile => {
  const { stats: s } = p;
  // Newest first: "G1" is the latest game.
  const games = sortByPlayed(p.records).reverse().slice(0, MAX_GAMES);
  const gameNo = new Map(games.map((r, i) => [r.id, i + 1]));
  const lines: string[] = [];

  lines.push(
    `Reviewed games: ${s.games} (${s.wins} wins, ${s.losses} losses, ${s.draws} draws).`
  );
  if (p.rating || p.goal)
    lines.push(
      `Rating: ${p.rating ?? "unknown"}, goal: ${p.goal ?? "not set"}${p.ratingSite ? ` (${p.ratingSite})` : ""}.`
    );
  lines.push(
    `Average accuracy ${s.accuracy.toFixed(1)}% (last 5 games ${s.recentAccuracy.toFixed(1)}%${s.earlierAccuracy !== undefined ? `, before that ${s.earlierAccuracy.toFixed(1)}%` : ""}).`,
    `Per game: ${s.blundersPerGame.toFixed(1)} blunders, ${s.mistakesPerGame.toFixed(1)} mistakes, ${s.inaccuraciesPerGame.toFixed(1)} inaccuracies, ${s.missedChancesPerGame.toFixed(1)} missed chances to punish the opponent.`,
    `Share of the advantage given away by phase: opening ${pct(s.phaseShare.opening)}, middlegame ${pct(s.phaseShare.middlegame)}, endgame ${pct(s.phaseShare.endgame)}.`
  );
  if (s.openings.length)
    lines.push(
      `Openings: ${s.openings
        .slice(0, 6)
        .map(
          (o) =>
            `${o.name} (${o.games} games, ${pct(o.score)} score, ${o.accuracy.toFixed(0)}% accuracy)`
        )
        .join("; ")}.`
    );

  // The moves the AI may name: the worst mistakes, then pattern examples.
  const moves: Record<string, ChatMove> = {};
  const idOf = new Map<string, string>();
  const moveLines: string[] = [];
  const timeOf = new Map(games.map((r) => [r.id, gameTime(r)]));
  const addMove = (r: CoachGameRecord, ply: number): string | undefined => {
    const key = `${r.id}:${ply}`;
    const known = idOf.get(key);
    if (known) return known;
    const e = r.errors?.find((x) => x.ply === ply);
    const g = gameNo.get(r.id);
    if (!e || !g) return undefined;
    const id = `M${moveLines.length + 1}`;
    idOf.set(key, id);
    moves[id] = {
      recordId: r.id,
      ply,
      label: e.label,
      opponent: r.student === "w" ? r.black : r.white,
    };
    const tags = e.tags
      .filter((t): t is MistakeTag => t in TAG_NAMES)
      .map((t) => TAG_NAMES[t].toLowerCase());
    const depth =
      e.depth === undefined
        ? ""
        : e.depth === 0
          ? "no material lost right away (positional)"
          : e.depth === 1
            ? "punished on the opponent's very next move"
            : `punished ${e.depth} opponent moves later (needed calculation)`;
    const t = timeOf.get(r.id)?.errors.find((x) => x.ply === ply);
    const time = t
      ? `thought ${Math.round(t.spent)} s (usual ${Math.round(timeOf.get(r.id)!.usual)} s) with ${mmss(t.before)} on the clock`
      : "";
    moveLines.push(
      `${id}: G${g}, ${e.label}, ${e.classification ?? "error"}, ${e.phase}, lost ${e.winLoss}% win chance${e.bestSan ? `, best was ${e.bestSan}` : ""}${[
        depth,
        tags.length ? tags.join(", ") : "",
        time,
      ]
        .filter(Boolean)
        .map((x) => `, ${x}`)
        .join("")}`
    );
    return id;
  };

  const worst = games
    .flatMap((r) => (r.errors ?? []).map((e) => ({ r, e })))
    .sort((a, b) => b.e.winLoss - a.e.winLoss)
    .slice(0, MAX_MOVES);
  for (const { r, e } of worst) addMove(r, e.ply);

  const byId = new Map(games.map((r) => [r.id, r]));
  const patterns = findPatterns(games, 5).map((pt) => {
    const ids = pt.examples
      .map((x) => byId.get(x.recordId) && addMove(byId.get(x.recordId)!, x.ply))
      .filter(Boolean);
    return `${pt.title}: ${pt.count} times in ${pt.games} games${ids.length ? ` (for example ${ids.join(", ")})` : ""}.`;
  });

  const known = games
    .flatMap((r) => r.errors ?? [])
    .filter((e) => e.depth !== undefined);
  const depthLine = known.length
    ? `How far ahead the punishment came, over ${known.length} mistakes: ${known.filter((e) => e.depth === 1).length} on the opponent's very next move, ${known.filter((e) => (e.depth ?? 0) >= 2).length} after 2 or more opponent moves, ${known.filter((e) => e.depth === 0).length} positional.`
    : "";

  const clock = summarizeTime(games).map(
    (c) =>
      `${c.speed}, ${c.games} games with clock times: ${c.errors} mistakes; ${c.fastErrors} on quick moves (under a third of the usual time), ${c.longErrors} after a long think, ${c.lowErrors} when low on time; ${c.losses} losses, ${c.lostOnTime} on time, ${c.lostWithTimeLeft} with over half the clock left.`
  );

  const gameLines = games.map((r, i) => {
    const tc = parseTimeControl(r.timeControl);
    return `G${i + 1}: ${new Date(playedAt(r)).toISOString().slice(0, 10)}, ${tc ? `${speedOf(tc)} ${r.timeControl}` : "no time control"}, played ${r.student === "w" ? "White" : "Black"}, ${r.result}, accuracy ${r.accuracy.toFixed(0)}%${r.opening ? `, ${r.opening}` : ""}.`;
  });

  const text = [
    "STATS",
    ...lines,
    "",
    "RECURRING PATTERNS",
    ...(patterns.length ? patterns : ["None seen twice yet."]),
    depthLine,
    "",
    "CLOCK",
    ...(clock.length ? clock : ["No games with clock times."]),
    "",
    `GAMES (newest first${games.length < p.records.length ? `, the latest ${games.length}` : ""})`,
    ...gameLines,
    "",
    "MISTAKES YOU MAY NAME (worst first, then pattern examples)",
    ...(moveLines.length ? moveLines : ["None."]),
  ]
    .filter((l, i, all) => l !== "" || all[i - 1] !== "")
    .join("\n");

  return { text, moves };
};

export const chatSystem = (profile: CoachProfile) =>
  [
    "You are the student's chess coach in Open Chess Coach, chatting with them about their own games.",
    "Below are facts from Stockfish's review of those games. They are the only truth you have.",
    "Rules:",
    "- Base every claim on these facts, with numbers. If the facts don't show something, say so plainly instead of guessing.",
    "- Never invent moves, variations or positions. Mention only the moves listed below, and when you do, write the move's id in square brackets right after it, like 23. Nc3 [M3], so the student can open it.",
    '- Speak to the student as "you", warmly and honestly, in simple words.',
    "- Keep answers under 150 words unless they ask for a plan. No headings. Use **bold** for at most one key idea.",
    "- End with one concrete thing to do: a habit, or a free exercise (Lichess puzzle themes, or Practice and Review on this site).",
    "",
    profile.text,
  ].join("\n");

export type ChatPart = string | { id: string; move: ChatMove };

// The answer as text and move links. Ids the AI made up are dropped, and a
// link takes the place of the move's name written right before it.
export const splitAnswer = (
  text: string,
  moves: Record<string, ChatMove>
): ChatPart[] => {
  const parts: ChatPart[] = [];
  const re = /\s*\[((?:M\d+)(?:\s*,\s*M\d+)*)\]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    let before = text.slice(last, m.index);
    const ids = m[1].split(/\s*,\s*/).filter((id) => moves[id]);
    const label = ids.length ? moves[ids[0]].label : undefined;
    if (label && before.endsWith(label))
      before = before.slice(0, -label.length);
    parts.push(before);
    ids.forEach((id, i) => {
      if (i) parts.push(" ");
      parts.push({ id, move: moves[id] });
    });
    last = m.index! + m[0].length;
  }
  parts.push(text.slice(last));
  return parts.filter((p) => p !== "");
};

export const SUGGESTIONS = [
  "What am I doing wrong?",
  "Am I using my clock well?",
  "Am I calculating far enough?",
  "What should I practise this week?",
];
