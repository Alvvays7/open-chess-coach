// Playing a live game against the coach: how strong he plays, and when he
// stops the game to let you think again. Everything here is plain logic; the
// game itself runs in sections/playCoach.
import { Chess } from "chess.js";
import { CommentaryInput, getMistakeTags } from "@/lib/commentary";
import { MoveClassification } from "@/types/enums";

export const COACH_NAME = "Coach";

// These games don't count in your stats: the coach's warnings and take-backs
// would make you look better than you played.
export const isCoachGame = (game: Chess): boolean => {
  const { White, Black } = game.getHeaders();
  return (
    (White === "You" && Black === COACH_NAME) ||
    (White === COACH_NAME && Black === "You")
  );
};

// ---- how strong he plays -----------------------------------------------------

export type LevelName = "Easy" | "Medium" | "Hard";

const EASIEST = 1320; // the weakest Stockfish can play
const STRONGEST = 3190;
const STEP = 250;
const DEFAULT_MEDIUM = EASIEST + STEP;

// Three levels around your rating, as far as Stockfish's range allows.
export const coachLevels = (
  rating = DEFAULT_MEDIUM
): Record<LevelName, number> => {
  const medium = Math.min(
    Math.max(Math.round(rating / 10) * 10, EASIEST + STEP),
    STRONGEST - STEP
  );
  return { Easy: medium - STEP, Medium: medium, Hard: medium + STEP };
};

export const suggestedLevel = (rating?: number): LevelName =>
  rating !== undefined && rating >= DEFAULT_MEDIUM ? "Medium" : "Easy";

// ---- when he stops the game --------------------------------------------------

// A question about the move you just made, if it's costly enough to stop the
// game for. It points at the problem without giving the answer away.
export const stopQuestion = (
  move: CommentaryInput & { endsInDraw?: boolean }
): string | undefined => {
  const blunder = move.classification === MoveClassification.Blunder;
  if (!blunder && move.classification !== MoveClassification.Mistake) return;

  if (move.endsInDraw)
    return "This ends the game in a draw, and you were better. Want to look for something else?";

  const you = move.fenBefore.split(" ")[1];
  const rival = you === "w" ? "Black" : "White";
  const tags = getMistakeTags(move);
  const mateIn = Math.abs(move.lineAfter?.mate ?? Infinity);

  if (tags.includes("allowed-mate") && mateIn <= 3)
    return `Look at your king. What can ${rival} do next?`;
  if (tags.includes("hung-piece")) return `What can ${rival} take now?`;
  if (tags.includes("allowed-fork"))
    return `Can ${rival} attack two of your pieces at once?`;

  // Smaller slips with nothing concrete to find aren't worth stopping for.
  if (!blunder) return;
  if (tags.includes("missed-mate"))
    return "You had a forced checkmate here. Can you find it?";
  if (tags.includes("missed-material"))
    return "There was a strong capture here. Can you find it?";
  return `This gives a lot away. What does ${rival} want to play next?`;
};
