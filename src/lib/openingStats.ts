// Your openings, from the games you counted: results, accuracy, where the
// game leaves known theory, and the opening mistakes you repeat.
import { Chess } from "chess.js";
import { openings } from "@/data/openings";
import { CoachError, CoachGameRecord } from "@/lib/coachHistory";

const BOOK = new Set(openings.map((o) => o.fen));

export interface OpeningError {
  recordId: string;
  opponent: string;
  error: CoachError;
}

export interface OpeningGroup {
  key: string; // color + family
  family: string; // "Italian Game"
  color: "w" | "b";
  games: number;
  wins: number;
  draws: number;
  losses: number;
  score: number; // 0-100, a draw counts half
  accuracy: number;
  variations: string[]; // most played first
  bookUntil?: number; // average move number where the game leaves known theory
  errors: OpeningError[]; // worst first
  slip?: { error: OpeningError; count: number }; // the one to fix first
}

const isOpeningError = (e: CoachError) =>
  e.phase === "opening" || e.tags.includes("opening");

// Last ply (1-based) whose position is a named opening.
const lastBookPly = (pgn: string): number | undefined => {
  try {
    const game = new Chess();
    game.loadPgn(pgn);
    const replay = new Chess();
    let last = 0;
    game.history().forEach((san, i) => {
      replay.move(san);
      if (BOOK.has(replay.fen().split(" ")[0])) last = i + 1;
    });
    return last || undefined;
  } catch {
    return undefined;
  }
};

export const familyOf = (name: string) => name.split(":")[0].trim();

export function buildOpeningStats(records: CoachGameRecord[]): OpeningGroup[] {
  const groups = new Map<
    string,
    OpeningGroup & {
      names: Map<string, number>;
      exits: number[];
      acc: number[];
    }
  >();

  for (const r of records) {
    if (!r.opening) continue;
    const family = familyOf(r.opening);
    const key = `${r.student}:${family}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        family,
        color: r.student,
        games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        score: 0,
        accuracy: 0,
        variations: [],
        errors: [],
        names: new Map(),
        exits: [],
        acc: [],
      };
      groups.set(key, g);
    }
    g.games++;
    if (r.result === "win") g.wins++;
    else if (r.result === "draw") g.draws++;
    else if (r.result === "loss") g.losses++;
    g.acc.push(r.accuracy);
    g.names.set(r.opening, (g.names.get(r.opening) ?? 0) + 1);
    if (r.pgn) {
      const ply = lastBookPly(r.pgn);
      if (ply) g.exits.push(Math.floor(ply / 2) + 1);
    }
    const opponent = r.student === "w" ? r.black : r.white;
    for (const error of r.errors ?? []) {
      if (isOpeningError(error))
        g.errors.push({ recordId: r.id, opponent, error });
    }
  }

  return [...groups.values()]
    .map(({ names, exits, acc, ...g }) => {
      const decided = g.wins + g.draws + g.losses;
      const errors = [...g.errors].sort(
        (a, b) => b.error.winLoss - a.error.winLoss
      );
      // A slip you repeat (same position, same move) beats a one-off.
      const repeats = new Map<string, OpeningError[]>();
      for (const e of errors) {
        const k = `${e.error.fenBefore.split(" ")[0]}|${e.error.san}`;
        repeats.set(k, [...(repeats.get(k) ?? []), e]);
      }
      const top = [...repeats.values()].sort(
        (a, b) => b.length - a.length || b[0].error.winLoss - a[0].error.winLoss
      )[0];
      return {
        ...g,
        errors,
        score: decided
          ? Math.round(((g.wins + g.draws / 2) / decided) * 100)
          : 0,
        accuracy: acc.reduce((a, b) => a + b, 0) / (acc.length || 1),
        variations: [...names.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([n]) => n),
        bookUntil: exits.length
          ? Math.round(exits.reduce((a, b) => a + b, 0) / exits.length)
          : undefined,
        slip: top ? { error: top[0], count: top.length } : undefined,
      };
    })
    .sort((a, b) => b.games - a.games || b.score - a.score);
}

// What the coach says at the top of the Openings page.
export function openingsCoachSays(groups: OpeningGroup[]): {
  title: string;
  lines: string[];
  mood: "happy" | "thinking" | "neutral";
} {
  const total = groups.reduce((a, g) => a + g.games, 0);
  if (!total) {
    return {
      mood: "neutral",
      title: "Let's look at your openings.",
      lines: [
        "Count a few of your games and I'll show which openings work for you, and where you go wrong.",
      ],
    };
  }
  const solid = groups.filter((g) => g.games >= 2);
  const lines: string[] = [];
  const best = [...solid].sort((a, b) => b.score - a.score)[0];
  const worst = [...solid]
    .filter((g) => g !== best)
    .sort((a, b) => a.score - b.score || b.errors.length - a.errors.length)[0];
  // "with the Italian Game as White", "against the Sicilian Defense as White".
  const theirs = (g: OpeningGroup) =>
    g.color === "w"
      ? /Defen[cs]e/.test(g.family)
      : !/Defen[cs]e|Declined|Accepted|Countergambit/.test(g.family);
  const phrase = (g: OpeningGroup) =>
    `${theirs(g) ? "against" : "with"} the ${g.family} as ${g.color === "w" ? "White" : "Black"}`;

  if (best && best.score > 50) {
    lines.push(`You do best ${phrase(best)}: you score ${best.score}%.`);
  }
  if (worst && worst.score < 50) {
    lines.push(`You lose the most points ${phrase(worst)} (${worst.score}%).`);
  }
  const slipGroup =
    groups.find((g) => g.slip && g.slip.count >= 2) ??
    groups.find((g) => g.slip);
  if (slipGroup?.slip) {
    const { error, count } = slipGroup.slip;
    lines.push(
      `${count >= 2 ? `You've played ${error.error.label} ${count} times` : `You played ${error.error.label}`} in the ${slipGroup.family}${error.error.bestSan ? `; ${error.error.bestSan} is better` : ""}.`
    );
  }
  if (!lines.length) {
    lines.push(
      total < 5
        ? "Review a few more of your games and I'll spot patterns in your openings."
        : "No opening is hurting you much. Nice! Keep an eye on the ones below."
    );
  }
  return {
    mood: slipGroup?.slip || (worst && worst.score < 50) ? "thinking" : "happy",
    title:
      total < 3
        ? "Here's how your openings look so far."
        : "Here's how your openings are going.",
    lines,
  };
}
