// What the coach remembers of a live game, and how he sums it up at the end.
import { moveNumber, pliesPlayed } from "@/lib/boardFacts";
import { Chess } from "chess.js";
import { CoachError, toCoachError } from "@/lib/coachHistory";
import { CommentaryInput, MistakeTag } from "@/lib/commentary";
import { getLineWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { formatMoveLabel, getPhase } from "@/lib/gameReport";
import { Color, MoveClassification as C } from "@/types/enums";

export interface GameNotes {
  ratings?: Record<number, C>; // your moves, by ply
  mistakes?: CoachError[]; // also the ones you took back
  tookBack?: number;
}

const BIG_MISTAKES: (C | undefined)[] = [C.Mistake, C.Blunder];
const SMALL_SLIPS: (C | undefined)[] = [C.Inaccuracy];

// The move just played as a puzzle for Practice, if it was a real mistake.
const mistakeIn = (game: Chess, m: CommentaryInput): CoachError | undefined => {
  const move = game.history({ verbose: true }).at(-1);
  const best = m.linesBefore[0];
  if (!move || !best || !BIG_MISTAKES.includes(m.classification)) return;
  const ply = game.history().length;
  const win = (line = best) => {
    const white = getLineWinPercentage(line);
    return move.color === "w" ? white : 100 - white;
  };
  const error = toCoachError(
    {
      idx: ply,
      moveNumber: moveNumber(move),
      color: move.color,
      san: move.san,
      fenBefore: move.before,
      classification: m.classification,
      winLoss: Math.max(0, win() - win(m.lineAfter)),
      phase: getPhase(pliesPlayed(game), move.before, false),
    },
    move.lan,
    m.linesBefore,
    m.lineAfter
  );
  return error.goodMoves.length ? error : undefined;
};

// Adds the move just rated to his notes. A second try at the same move keeps
// the worse of the two mistakes.
export const noteMove = (
  notes: GameNotes,
  game: Chess,
  m: CommentaryInput
): GameNotes => {
  const ply = game.history().length;
  const mistake = mistakeIn(game, m);
  const known = notes.mistakes?.find((e) => e.ply === ply);
  const isWorse = mistake && mistake.winLoss > (known?.winLoss ?? -1);
  return {
    ratings: m.classification
      ? { ...notes.ratings, [ply]: m.classification }
      : notes.ratings,
    mistakes: isWorse
      ? [...(notes.mistakes ?? []).filter((e) => e !== known), mistake]
      : notes.mistakes,
  };
};

export interface GameSummary {
  rated: number;
  good: number;
  mistakes: number;
  best?: { label: string; rating: C };
}

export const summarize = (game: Chess, notes: GameNotes): GameSummary => {
  const moves = game.history({ verbose: true });
  // Moves you took back and never replayed don't count.
  const kept = Object.entries(notes.ratings ?? {})
    .map(([ply, rating]) => ({ ply: Number(ply), rating }))
    .filter(({ ply }) => ply <= moves.length);
  const best =
    kept.find((m) => m.rating === C.Splendid) ??
    kept.find((m) => m.rating === C.Perfect);
  const mistakes = kept.filter((m) => BIG_MISTAKES.includes(m.rating)).length;
  const slips = kept.filter((m) => SMALL_SLIPS.includes(m.rating)).length;
  return {
    rated: kept.length,
    good: kept.length - mistakes - slips,
    mistakes,
    best: best && {
      label: formatMoveLabel({
        moveNumber: moveNumber(moves[best.ply - 1]),
        color: moves[best.ply - 1].color,
        san: moves[best.ply - 1].san,
      }),
      rating: best.rating,
    },
  };
};

const times = (n: number) => (n === 2 ? "twice" : `${n} times`);

const ADVICE: Partial<Record<MistakeTag, string>> = {
  "allowed-mate": "Next time, check your king before each move.",
  "hung-piece": "Before each move, look at what I can take.",
  "allowed-fork": "Watch for moves that attack two of your pieces.",
  "missed-mate": "When my king is open, look at every check you have.",
  "missed-material": "Before each move, look for something you can take.",
  "missed-fork": "Look for one move that attacks two of my pieces.",
  "threw-advantage": "When you're ahead, keep it simple and trade pieces.",
};

// The one thing to take away from the game.
export const closingAdvice = (
  game: Chess,
  you: Color,
  notes: GameNotes
): string | undefined => {
  const mistakes = notes.mistakes ?? [];
  if (!mistakes.length) {
    if (game.history().length < 16) return undefined; // too short to say
    return game.isCheckmate() && game.turn() !== you
      ? "And not one big mistake. Want me to play harder next time?"
      : "You didn't make one big mistake. That's the hard part!";
  }
  const [tag, count] = (Object.keys(ADVICE) as MistakeTag[])
    .map((t) => [t, mistakes.filter((e) => e.tags.includes(t)).length] as const)
    .reduce((a, b) => (b[1] > a[1] ? b : a));
  if (!count) return "Your next step: take a little more time on each move.";
  return count === 1
    ? ADVICE[tag]
    : `${ADVICE[tag]} It came up ${times(count)}.`;
};
