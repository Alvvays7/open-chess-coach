// How the coach sees a live game: he studies each position once, and from that
// both rates your moves and picks his own.
import { Chess } from "chess.js";
import { getEvaluateGameParams, isDrawByRuleAt } from "@/lib/chess";
import { coachLevel } from "@/lib/coachLevel";
import { Commentary, CommentaryInput, getCommentary } from "@/lib/commentary";
import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { finishedEval } from "@/lib/engine/helpers/parseResults";
import { UciEngine } from "@/lib/engine/uciEngine";
import { MoveClassification } from "@/types/enums";
import { PositionEval } from "@/types/eval";

// Capped by work, so a slow phone still answers in a second or two.
const LOOK = { depth: 16, nodes: 500_000 };
// A mistake or blunder gets a second, deeper look before he speaks up.
const SECOND_LOOK = { depth: 20, nodes: 1_000_000 };

export interface Verdict {
  san: string;
  classification?: MoveClassification;
  comment?: Commentary;
  move: CommentaryInput & { endsInDraw: boolean };
}

export const createCoachEyes = (engine: UciEngine, elo: number) => {
  const looks = new Map<string, ReturnType<UciEngine["judgeAndPick"]>>();
  const seen = new Map<string, PositionEval>();

  const look = (fen: string) => {
    const known = looks.get(fen);
    if (known) return known;
    const found = engine.judgeAndPick(fen, { elo, ...LOOK }).then((result) => {
      seen.set(fen, result.position);
      return result;
    });
    looks.set(fen, found);
    return found;
  };

  // Rates the last move played, and puts it in words.
  const judgeLastMove = async (
    game: Chess,
    isStudent: boolean
  ): Promise<Verdict> => {
    const { fens, uciMoves } = getEvaluateGameParams(game);
    const last = uciMoves.length;
    const fen = fens[last];
    const fenBefore = fens[last - 1];

    await look(fenBefore);
    if (game.isCheckmate()) seen.set(fen, finishedEval(game.turn()));
    else if (game.isGameOver()) seen.set(fen, finishedEval());
    else await look(fen);

    // Only the last two positions matter for the last move's rating, so
    // older ones he hasn't seen (after a reload) can stand in as level.
    const rate = () =>
      getMovesClassification(
        fens.map((f) => seen.get(f) ?? finishedEval()),
        uciMoves,
        fens
      )[last];

    let rated = rate();
    const costly =
      rated.moveClassification === MoveClassification.Mistake ||
      rated.moveClassification === MoveClassification.Blunder;
    if (costly && !game.isGameOver()) {
      const deeper = await engine.judgeAndPick(fen, { elo, ...SECOND_LOOK });
      seen.set(fen, deeper.position);
      rated = rate();
    }

    const drawRule = isDrawByRuleAt(fens, last);
    const move = {
      fenBefore,
      uci: uciMoves[last - 1],
      classification: rated.moveClassification,
      linesBefore: seen.get(fenBefore)?.lines ?? [],
      lineAfter: rated.lines[0],
      opening: rated.opening,
      isStudent,
      drawRule: drawRule && drawRule !== "material" ? drawRule : undefined,
      level: coachLevel(),
      endsInDraw: game.isDraw(),
    };
    return {
      san: game.history().at(-1) ?? "",
      classification: rated.moveClassification,
      comment: getCommentary(move),
      move,
    };
  };

  return {
    // Studying your position while you think makes his verdict instant.
    look,
    judgeLastMove,
    pickMove: async (fen: string) => (await look(fen)).pick,
  };
};
