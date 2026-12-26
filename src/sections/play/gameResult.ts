// What happens once a game played here is over: how it ended, and opening it
// in Game Review.
import { useRouter } from "next/router";
import { Chess } from "chess.js";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { setGameHeaders } from "@/lib/chess";
import { Color } from "@/types/enums";

export const resultLabel = (game: Chess, you: Color, opponent: string) => {
  if (game.isCheckmate())
    return `${game.turn() === you ? opponent : "You"} won by checkmate!`;
  if (game.isInsufficientMaterial()) return "Draw by insufficient material";
  if (game.isStalemate()) return "Draw by stalemate";
  if (game.isThreefoldRepetition()) return "Draw by threefold repetition";
  if (game.isDraw()) return "Draw by fifty-move rule";
  return "You resigned";
};

export const useOpenReview = () => {
  const { addGame } = useGameDatabase();
  const router = useRouter();

  return async (game: Chess, you: Color) => {
    const gameId = await addGame(
      setGameHeaders(game, { resigned: game.isGameOver() ? undefined : you })
    );
    await router.push({ pathname: "/", query: { gameId } });
  };
};
