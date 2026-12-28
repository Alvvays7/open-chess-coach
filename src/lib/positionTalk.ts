// What the coach says first when you play on from a position in a review: who
// is better, one thing to aim for, and whose move it is. All of it is read off
// the board or the engine's line, so it's always true.
import { Chess } from "chess.js";
import {
  atRisk,
  isEndgame,
  materialOf,
  PIECE_NAME,
  pieces,
} from "./boardFacts";
import { moverMate } from "./commentary";
import { getLineWinPercentage } from "./engine/helpers/winPercentage";
import { LineEval } from "@/types/eval";
import { Color } from "@/types/enums";

type Line = Pick<LineEval, "cp" | "mate">;

// Your winning chances, 0-100. Unknown while there's no engine line yet.
const chances = (you: Color, line?: Line) => {
  if (!line || (line.cp === undefined && !line.mate)) return undefined;
  const white = getLineWinPercentage(line as LineEval);
  return you === Color.White ? white : 100 - white;
};

const whoIsBetter = (win: number | undefined, material: number) => {
  if (win === undefined)
    return material > 0
      ? "You have more material here."
      : material < 0
        ? "I have more material here."
        : "The material is even here.";
  if (win >= 90) return "You're winning here.";
  if (win >= 70) return "You're better here.";
  if (win >= 58) return "You're a little better here.";
  if (win > 42) return "It's about even here.";
  if (win > 30) return "I'm a little better here.";
  return win > 10 ? "I'm better here." : "I'm winning here.";
};

const whatToAimFor = (
  board: Chess,
  you: Color,
  win: number | undefined,
  material: number
) => {
  if (board.turn() === you) {
    if (board.inCheck()) return "You're in check, so deal with that first.";
    const [worst] = pieces(board)
      .filter((p) => p.color === you)
      .map((p) => ({ ...p, risk: atRisk(board, p.square) }))
      .filter((p) => p.risk > 0)
      .sort((a, b) => b.risk - a.risk);
    if (worst)
      return `Your ${PIECE_NAME[worst.type]} on ${worst.square} is under attack, so keep an eye on it.`;
  }
  if (win !== undefined && win <= 30)
    return "Make me work for it, and look for a chance to fight back.";
  if (isEndgame(board))
    return "With so few pieces left, bring your king into the game.";
  if (win !== undefined && win >= 70)
    return material > 0
      ? "You're ahead, so trading pieces usually helps."
      : "Keep your pieces active, and check what I can do before each move.";
  const { k, q } = board.getCastlingRights(you);
  if (k || q) return "Getting your king safe is a good first goal.";
  return "Find the piece that's doing the least, and give it a better square.";
};

export const aboutPosition = (
  fen: string,
  you: Color,
  line?: Line,
  instead?: string // the move you're taking back
): string => {
  const board = new Chess(fen);
  const mate = moverMate(line, you);
  const material = materialOf(fen, you);
  const win = chances(you, line);
  return [
    instead && `We're back to just before ${instead}.`,
    mate && mate > 0
      ? "You have a forced checkmate here, so look at your checks first."
      : `${whoIsBetter(win, material)} ${whatToAimFor(board, you, win, material)}`,
    board.turn() === you ? "Your move." : "I'll go first.",
  ]
    .filter(Boolean)
    .join(" ");
};
