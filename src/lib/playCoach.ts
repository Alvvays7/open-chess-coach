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

// All in Chess.com rapid ratings, like the Roadmap.
const WEAKEST = 300;
const STRONGEST = 3000;
const STEP = 250;
const NEW_PLAYER = 700; // Medium, when your rating isn't known

// Three levels around your rating.
export const coachLevels = (rating = NEW_PLAYER): Record<LevelName, number> => {
  const medium = Math.min(
    Math.max(Math.round(rating / 50) * 50, WEAKEST + STEP),
    STRONGEST - STEP
  );
  return { Easy: medium - STEP, Medium: medium, Hard: medium + STEP };
};

// The level closest to yours, or Easy when your rating isn't known.
export const yourLevel = (rating?: number): LevelName => {
  if (rating === undefined) return "Easy";
  const levels = Object.entries(coachLevels(rating)) as [LevelName, number][];
  const away = (elo: number) => Math.abs(elo - rating);
  return levels.reduce((a, b) => (away(b[1]) < away(a[1]) ? b : a))[0];
};

// Up to here he picks moves like a person of that rating (lib/humanMoves.ts).
// Above it he plays as Stockfish set to an Elo, which runs a little higher
// than Chess.com's ratings (measured in docs/CALIBRATION.md).
const HUMAN_UP_TO = 1500;
const STOCKFISH_AHEAD = 150;

export const stockfishElo = (rating: number): number | undefined =>
  rating > HUMAN_UP_TO ? rating + STOCKFISH_AHEAD : undefined;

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
