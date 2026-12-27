// The student's recurring mistakes across their reviewed games, in plain
// words, each with the games that show it. Every fact here comes from the
// engine's review: nothing is guessed. The AI chat reads the same list.
import type { CoachGameRecord } from "@/lib/coachHistory";
import { MistakeTag, TAG_NAMES } from "@/lib/commentary";

export type PatternId = MistakeTag | "deep";

export interface PatternExample {
  recordId: string;
  ply: number;
  label: string; // "12... Bxc3"
  opponent: string;
  winLoss: number;
}

export interface Pattern {
  id: PatternId;
  title: string;
  count: number; // mistakes that show it
  games: number; // in how many games
  text: string; // the habit that fixes it
  examples: PatternExample[]; // the worst ones, at most 3
  puzzles?: { label: string; url: string }; // free practice on Lichess
}

const ADVICE: Record<PatternId, string> = {
  "allowed-mate":
    "Before every move, look at each check your opponent could give next.",
  "missed-mate":
    "When the enemy king is short of squares, look at every check you have first.",
  "hung-piece":
    "Before you move, ask which of your pieces nothing protects, and what your opponent's last move attacks.",
  "allowed-fork":
    "Look for squares where one enemy piece, often a knight, could hit two of yours at once.",
  "missed-material":
    "Each move, look at every capture you have, and at what your opponent left unprotected.",
  "missed-fork": "Look for a move that attacks two things at once.",
  "threw-advantage":
    "When you're ahead, stop your opponent's threats and trade pieces before you attack.",
  "missed-quiet":
    "Not every good move is a capture or a check: look for moves that improve a piece or stop a threat.",
  deep: "Before you move, follow your opponent's checks, captures and threats two or three moves deep.",
};

const TITLES: Record<PatternId, string> = {
  ...TAG_NAMES,
  deep: "Didn't see far enough ahead",
};

const lichess = (theme: string, label: string) => ({
  label: `Lichess puzzles: ${label}`,
  url: `https://lichess.org/training/${theme}`,
});

const PUZZLES: Partial<Record<PatternId, Pattern["puzzles"]>> = {
  "allowed-mate": lichess("defensiveMove", "Defensive move"),
  "missed-mate": lichess("mateIn2", "Mate in 2"),
  "hung-piece": lichess("hangingPiece", "Hanging piece"),
  "allowed-fork": lichess("fork", "Fork"),
  "missed-material": lichess("hangingPiece", "Hanging piece"),
  "missed-fork": lichess("fork", "Fork"),
  "missed-quiet": lichess("quietMove", "Quiet move"),
  deep: lichess("long", "Long puzzles"),
};

// "Missed a strong quiet move" is what's left when nothing else fits: too
// vague to lead with.
const LEADS = (Object.keys(TAG_NAMES) as MistakeTag[]).filter(
  (t) => t !== "missed-quiet"
);

// The punishment took 2 or more of the opponent's moves.
export const isDeep = (e: { depth?: number }) => (e.depth ?? 0) >= 2;

export const isPattern = (id: unknown): id is PatternId =>
  Object.keys(TITLES).includes(String(id));

export const showsPattern = (
  e: { depth?: number; tags: string[] },
  id: PatternId
) => (id === "deep" ? isDeep(e) : e.tags.includes(id));

// The student's top patterns, most frequent first. Only from 3 reviewed games
// on, and only what happened at least twice.
export const findPatterns = (
  records: CoachGameRecord[],
  max = 3
): Pattern[] => {
  if (records.length < 3) return [];
  const errors = records.flatMap((r) =>
    (r.errors ?? []).map((e) => ({ ...e, record: r }))
  );
  const ids: PatternId[] = [...LEADS, "deep"];
  const used = new Set<string>(); // moves already shown as examples

  return ids
    .map((id) => {
      const shown = errors.filter((e) => showsPattern(e, id));
      const lost = shown.reduce((n, e) => n + e.winLoss, 0);
      const worst = [...shown].sort((a, b) => b.winLoss - a.winLoss);
      const pattern: Pattern = {
        id,
        title: TITLES[id],
        count: shown.length,
        games: new Set(shown.map((e) => e.record.id)).size,
        text: ADVICE[id],
        examples: [],
        puzzles: PUZZLES[id],
      };
      return { pattern, lost, worst };
    })
    .filter(({ pattern }) => pattern.count >= 2)
    .sort((a, b) => b.pattern.count - a.pattern.count || b.lost - a.lost)
    .slice(0, max)
    .map(({ pattern, worst }) => {
      // The worst ones, but not the moves an earlier pattern already shows,
      // and one per game first, so the examples aren't all one game.
      const key = (e: (typeof worst)[number]) => `${e.record.id}:${e.ply}`;
      const seen = new Set<string>();
      const onePerGame = (e: (typeof worst)[number]) =>
        !seen.has(e.record.id) && !!seen.add(e.record.id);
      const fresh = worst.filter((e) => !used.has(key(e)));
      const picked = [...fresh.filter(onePerGame), ...fresh, ...worst]
        .filter((e, i, all) => all.indexOf(e) === i)
        .slice(0, 3);
      picked.forEach((e) => used.add(key(e)));
      pattern.examples = picked.map((e) => ({
        recordId: e.record.id,
        ply: e.ply,
        label: e.label,
        opponent: e.record.student === "w" ? e.record.black : e.record.white,
        winLoss: e.winLoss,
      }));
      return pattern;
    });
};

// How many mistakes in these games have a known depth: games reviewed before
// it was kept, without a saved analysis, have none.
export const depthKnown = (records: CoachGameRecord[]) =>
  records.flatMap((r) => r.errors ?? []).filter((e) => e.depth !== undefined)
    .length;
