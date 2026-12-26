// Loads a recorded game review (see tests/fixtures/games.mjs) and rates
// its moves the way the app does after the engine finishes.
import { readFileSync } from "node:fs";
import { getEvaluateGameParams, getGameFromPgn } from "@/lib/chess";
import { reviewGame } from "@/lib/commentary";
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
  ) => reviewGame({ moves, positions, student, drawRule, level })[ply - 1];

  // The rating of each move, in order.
  const ratings = positions.slice(1).map((p) => p.moveClassification);

  return { game, gameEval: ev, fens, moves, ratings, commentAt };
};
