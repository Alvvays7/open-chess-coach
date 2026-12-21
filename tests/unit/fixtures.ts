// Loads a recorded game review (see tests/fixtures/games.mjs) and rates
// its moves the way the app does after the engine finishes.
import { readFileSync } from "node:fs";
import { getEvaluateGameParams, getGameFromPgn } from "@/lib/chess";
import { getCommentary } from "@/lib/commentary";
import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { GameEval } from "@/types/eval";

export type FixtureName =
  | "repetition"
  | "trapMate"
  | "trapResign"
  | "winningButFlagged"
  | "stalemate"
  | "ruyLopez"
  | "scholarsMate";

export const load = (name: FixtureName) => {
  const { pgn, gameEval } = JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8")
  );
  const game = getGameFromPgn(pgn);
  const { fens, uciMoves } = getEvaluateGameParams(game);
  const positions = getMovesClassification(gameEval.positions, uciMoves, fens);
  const ev: GameEval = { ...gameEval, positions };
  const moves = game.history({ verbose: true });

  // What the coach says about the move at `ply` (1 = the first move).
  const commentAt = (
    ply: number,
    student: "w" | "b",
    drawRule?: "repetition" | "fifty",
    level?: "club" | "advanced"
  ) =>
    getCommentary({
      fenBefore: fens[ply - 1],
      uci: uciMoves[ply - 1],
      classification: positions[ply].moveClassification,
      linesBefore: positions[ply - 1].lines,
      lineAfter: positions[ply].lines[0],
      opening: positions[ply].opening,
      isStudent: moves[ply - 1].color === student,
      drawRule,
      level,
    });

  // The rating of each move, in order.
  const ratings = positions.slice(1).map((p) => p.moveClassification);

  return { game, gameEval: ev, fens, moves, ratings, commentAt };
};
