// A hint in three steps while you play the coach: an idea to look for, then
// the piece, then the move. It only says what's true of the engine's best move.
import { Chess } from "chess.js";
import {
  castles,
  forkTargets,
  newlyAttacked,
  newlySafe,
  PIECE_NAME,
  playUci,
} from "@/lib/boardFacts";
import { moverMate } from "@/lib/commentary";
import { danger } from "@/lib/humanMoves";
import { LineEval } from "@/types/eval";

export interface Hint {
  fen: string;
  uci: string;
  step: 1 | 2 | 3;
}

// What to look for, without naming the move.
export const hintIdea = (game: Chess, best: LineEval): string | undefined => {
  const fen = game.fen();
  const move = playUci(fen, best.pv[0]);
  if (!move) return undefined;
  const after = new Chess(move.after);
  const them = move.color === "w" ? "b" : "w";

  const mate = moverMate(best, move.color);
  if (mate === 1) return "You can checkmate me right now. Do you see it?";
  if (mate && mate > 1)
    return "You have a forced checkmate here. Take your time.";
  if (game.inCheck())
    return "You're in check. Can you move away, block it, or take the piece?";
  if (move.promotion) return "One of your pawns is ready for a promotion.";
  if (move.captured)
    return danger(new Chess(fen), move.to, them) > 0
      ? "I left something you can take. Do you see it?"
      : "Is there a trade you like here?";
  if (forkTargets(move.after, move.to).length >= 2)
    return "One of your moves attacks two of my pieces at once.";
  if (
    (move.piece !== "p" && danger(new Chess(fen), move.from, move.color) > 0) ||
    newlySafe(move)
  )
    return "I'm attacking one of your pieces. How can you look after it?";
  if (castles(move)) return "How safe is your king in the middle?";
  const target = newlyAttacked(move, them);
  if (target) return `Can you go after my ${PIECE_NAME[target.type]}?`;
  if (after.inCheck()) return "You have a useful check here.";

  const homeRank = move.color === "w" ? "1" : "8";
  if ("nb".includes(move.piece) && move.from[1] === homeRank)
    return "One of your pieces is still at home. Where would it help most?";
  if (move.piece === "p")
    return "cdef".includes(move.to[0]) && "3456".includes(move.to[1])
      ? "Can a pawn help you in the center?"
      : "A quiet pawn move would help here.";
  if (move.piece === "k") return "Your king has a better square.";
  return "One of your pieces has a better square. Which one?";
};

// The second and third steps.
export const hintAnswer = ({ fen, uci, step }: Hint): string | undefined => {
  const move = playUci(fen, uci);
  if (!move || step === 1) return undefined;
  return step === 2
    ? `Look at your ${PIECE_NAME[move.piece]} on ${move.from}.`
    : `I'd play ${move.san}.`;
};
