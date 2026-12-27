// A hint in three steps while you play the coach: an idea to look for, then
// the piece, then the move. It only says what's true of the engine's best move.
import { Chess } from "chess.js";
import {
  cap,
  castles,
  forkTargets,
  newlyAttacked,
  newlySafe,
  PIECE_NAME,
  playUci,
  VALUE,
} from "@/lib/boardFacts";
import { moverMate } from "@/lib/commentary";
import { danger } from "@/lib/humanMoves";
import { LineEval } from "@/types/eval";

export interface Hint {
  fen: string;
  uci: string;
  step: 1 | 2 | 3;
}

// Who you're playing: the coach himself, or "White".
export interface Rival {
  they: string;
  their: string;
  them: string;
}
export const ME: Rival = { they: "I", their: "my", them: "me" };

// What to look for, without naming the move: a few ways to say it.
export const hintIdeas = (
  game: Chess,
  best: Pick<LineEval, "pv" | "mate">,
  { they, their, them: object }: Rival = ME
): string[] | undefined => {
  const fen = game.fen();
  const move = playUci(fen, best.pv[0]);
  if (!move) return undefined;
  const after = new Chess(move.after);
  const them = move.color === "w" ? "b" : "w";

  const mate = moverMate(best, move.color);
  if (mate === 1)
    return [
      `You can checkmate ${object} right now. Do you see it?`,
      "One move ends the game here. Which one?",
    ];
  if (mate && mate > 1)
    return ["You have a forced checkmate here. Take your time."];
  if (game.inCheck())
    return [
      "You're in check. Can you move away, block it, or take the piece?",
      "First things first: you're in check. How do you get out?",
    ];
  if (move.promotion) return ["One of your pawns is ready for a promotion."];
  if (move.captured) {
    if (danger(new Chess(fen), move.to, them) > 0)
      return [
        `${they} left something you can take. Do you see it?`,
        "Look at what you can take here.",
      ];
    return VALUE[move.captured] < VALUE[move.piece]
      ? ["You can take something here, even if it looks protected."]
      : [
          "Is there a trade you like here?",
          "Look at what you can take, piece for piece.",
        ];
  }
  if (forkTargets(move.after, move.to).length >= 2)
    return [
      `One of your moves attacks two of ${their} pieces at once.`,
      "Can one piece go after two things together?",
    ];
  if (
    (move.piece !== "p" && danger(new Chess(fen), move.from, move.color) > 0) ||
    newlySafe(move)
  )
    return [
      `${they}${they === "I" ? "'m" : " is"} attacking one of your pieces. How can you look after it?`,
      "One of your pieces is in danger. Which one?",
    ];
  if (castles(move)) return ["How safe is your king in the middle?"];
  const target = newlyAttacked(move, them);
  if (target)
    return [
      `Can you go after ${their} ${PIECE_NAME[target.type]}?`,
      `${cap(their)} ${PIECE_NAME[target.type]} could be in trouble. How?`,
    ];
  if (after.inCheck()) return ["You have a useful check here."];

  const homeRank = move.color === "w" ? "1" : "8";
  if ("nb".includes(move.piece) && move.from[1] === homeRank)
    return [
      "One of your pieces is still at home. Where would it help most?",
      "Who hasn't joined the game yet?",
    ];
  if (move.piece === "p")
    return "cdef".includes(move.to[0]) && "3456".includes(move.to[1])
      ? [
          "Can a pawn help you in the center?",
          "Think about the middle of the board. A pawn can do something there.",
        ]
      : ["A quiet pawn move would help here."];
  if (move.piece === "k") return ["Your king has a better square."];
  return [
    "One of your pieces has a better square. Which one?",
    "Which of your pieces could be doing more?",
  ];
};

export const hintIdea = (game: Chess, best: LineEval): string | undefined =>
  hintIdeas(game, best)?.[0];

// The second and third steps.
export const hintAnswer = ({ fen, uci, step }: Hint): string | undefined => {
  const move = playUci(fen, uci);
  if (!move || step === 1) return undefined;
  return step === 2
    ? `Look at your ${PIECE_NAME[move.piece]} on ${move.from}.`
    : `I'd play ${move.san}.`;
};
