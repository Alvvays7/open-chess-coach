// Your openings, from the games you counted: results, accuracy, where the
// game leaves known theory, and the opening mistakes you repeat.
import { Chess } from "chess.js";
import { openings } from "@/data/openings";
import { CoachError, CoachGameRecord } from "@/lib/coachHistory";
import { NextStep, plural, REVIEW_MORE, times } from "@/lib/nextStep";
import { duePuzzles, focusOn, nextDueAt, Puzzle } from "@/lib/practice";
import { waitFor } from "@/lib/practiceVoice";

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

// "won 4, lost 2". Games without a result just count as games.
export const resultsOf = (g: OpeningGroup): string =>
  [
    g.wins && `won ${g.wins}`,
    g.draws && `drew ${g.draws}`,
    g.losses && `lost ${g.losses}`,
  ]
    .filter(Boolean)
    .join(", ") || plural(g.games, "game");

// "with the Italian Game as White", "against the Sicilian Defense as White".
const phrase = (g: OpeningGroup) => {
  const theirs =
    g.color === "w"
      ? /Defen[cs]e/.test(g.family)
      : !/Defen[cs]e|Declined|Accepted|Countergambit/.test(g.family);
  return `${theirs ? "against" : "with"} the ${g.family} as ${g.color === "w" ? "White" : "Black"}`;
};

// What the coach says at the top of the Openings page, and the one thing to
// do next.
export function openingsStep(
  groups: OpeningGroup[],
  puzzles: Puzzle[],
  startHint: string
): NextStep {
  if (!groups.length)
    return {
      talk: {
        mood: "happy",
        text: `Let's find out which openings win you games. ${startHint}`,
        note: "Then I'll show you where you go wrong in them.",
      },
    };

  // One game says nothing about an opening.
  const known = groups.filter((g) => g.wins + g.draws + g.losses >= 2);
  const best = [...known].sort((a, b) => b.score - a.score)[0];
  const worst = [...known].sort(
    (a, b) => a.score - b.score || b.errors.length - a.errors.length
  )[0];
  const says: string[] = [];
  if (best?.score > 50)
    says.push(`You do best ${phrase(best)}: you ${resultsOf(best)}.`);
  if (worst?.score < 50)
    says.push(`It's hardest ${phrase(worst)}: you ${resultsOf(worst)}.`);
  if (!says.length)
    says.push(
      known.length
        ? "Your openings are holding up. None of them wins or loses you much."
        : "You haven't played any opening twice yet, so it's too early to say which ones suit you."
    );

  const usual =
    groups.find((g) => g.slip && g.slip.count >= 2) ??
    groups.find((g) => g.slip);
  const mine = focusOn(puzzles, "opening");
  const due = duePuzzles(mine);
  const back = nextDueAt(mine);
  return {
    talk: {
      mood: usual || worst?.score < 50 ? "thinking" : "happy",
      text: says.join(" "),
      note:
        !due.length && back
          ? `You've done your opening puzzles for now. The next one comes back in ${waitFor(back - Date.now())}.`
          : usual && `In the ${usual.family}, ${slipWords(usual)}`,
    },
    action: due.length
      ? {
          label: `Practice my opening mistakes (${due.length})`,
          href: "/practice?focus=opening",
        }
      : REVIEW_MORE,
  };
}

// "you've played 5. Nxf7 3 times. Bxf7+ is better."
export const slipWords = ({ slip }: OpeningGroup): string => {
  if (!slip) return "";
  const { label, bestSan } = slip.error.error;
  const played =
    slip.count >= 2
      ? `you've played ${label} ${times(slip.count)}.`
      : `you played ${label}.`;
  return bestSan ? `${played} ${bestSan} is better.` : played;
};
