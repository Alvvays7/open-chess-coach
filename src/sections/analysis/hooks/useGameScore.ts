import { useAtomValue } from "jotai";
import { gameAtom, gameEvalAtom } from "../states";
import { MoveClassification } from "@/types/enums";
import { startsFromSetup } from "@/lib/chess";

// A rating guess needs real decisions: book and forced moves don't count.
const MIN_MOVES_FOR_RATING = 10;

// The headline result of a review: each player's accuracy and game rating.
export const useGameScore = () => {
  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  if (!gameEval) return undefined;

  // No rating guess for a set-up position: an easy endgame drill would
  // read "plays like 3000".
  const setup = startsFromSetup(game);
  // Moves each side actually had to think about.
  const thought = { white: 0, black: 0 };
  gameEval.positions.forEach((p, ply) => {
    if (ply === 0) return;
    const c = p.moveClassification;
    if (c === MoveClassification.Opening || c === MoveClassification.Forced)
      return;
    thought[ply % 2 === 1 ? "white" : "black"]++;
  });

  const rating = (side: "white" | "black") =>
    !setup && thought[side] >= MIN_MOVES_FOR_RATING
      ? gameEval.estimatedElo?.[side]
      : undefined;

  return {
    accuracy: gameEval.accuracy,
    rating: { white: rating("white"), black: rating("black") },
  };
};
