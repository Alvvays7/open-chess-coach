import { GameEval, LineEval, PositionEval } from "@/types/eval";
import {
  getLineWinPercentage,
  getPositionWinPercentage,
} from "./winPercentage";
import { MoveClassification } from "@/types/enums";
import { getIsGivenUp, settledGain } from "@/lib/boardFacts";
import { Chess } from "chess.js";
import { openings } from "@/data/openings";
import {
  getEvaluateGameParams,
  getIsPieceOffered,
  getIsPieceSacrifice,
  isSimplePieceRecapture,
} from "@/lib/chess";

export const getMovesClassification = (
  rawPositions: PositionEval[],
  uciMoves: string[],
  fens: string[]
): PositionEval[] => {
  const positionsWinPercentage = rawPositions.map(getPositionWinPercentage);
  let currentOpening: string | undefined = undefined;
  // A known position counts as book only the first time it's reached:
  // shuffling pieces back to it later is judged like any other move.
  const seen = new Set<string>([fens[0]?.split(" ")[0]]);

  const positions = rawPositions.map((rawPosition, index) => {
    if (index === 0) return rawPosition;

    const currentFen = fens[index].split(" ")[0];
    const repeated = seen.has(currentFen);
    seen.add(currentFen);
    const opening = repeated
      ? undefined
      : openings.find((opening) => opening.fen === currentFen);
    if (opening) currentOpening = opening.name;
    // Some blunders have a name too, like the Irish Gambit, which just loses
    // a knight. Those get rated like any other move.
    const blunder =
      getMoveBasicClassification(
        positionsWinPercentage[index - 1],
        positionsWinPercentage[index],
        fens[index - 1].split(" ")[1] === "w"
      ) === MoveClassification.Blunder;
    if (opening && !blunder) {
      return {
        ...rawPosition,
        opening: opening.name,
        moveClassification: MoveClassification.Opening,
      };
    }

    const prevPosition = rawPositions[index - 1];

    if (prevPosition.lines.length === 1) {
      return {
        ...rawPosition,
        opening: currentOpening,
        moveClassification: MoveClassification.Forced,
      };
    }

    const playedMove = uciMoves[index - 1];

    const lastPositionAlternativeLine: LineEval | undefined =
      prevPosition.lines.filter((line) => line.pv[0] !== playedMove)?.[0];
    const lastPositionAlternativeLineWinPercentage = lastPositionAlternativeLine
      ? getLineWinPercentage(lastPositionAlternativeLine)
      : undefined;

    const bestLinePvToPlay = rawPosition.lines[0].pv;

    const lastPositionWinPercentage = positionsWinPercentage[index - 1];
    const positionWinPercentage = positionsWinPercentage[index];

    const sideToMove = fens[index - 1].split(" ")[1];
    const isWhiteMove = sideToMove === "w";

    if (
      isSplendidMove(
        lastPositionWinPercentage,
        positionWinPercentage,
        isWhiteMove,
        playedMove,
        bestLinePvToPlay,
        fens[index - 1],
        lastPositionAlternativeLineWinPercentage
      )
    ) {
      return {
        ...rawPosition,
        opening: currentOpening,
        moveClassification: MoveClassification.Splendid,
      };
    }

    const fenTwoMovesAgo = index > 1 ? fens[index - 2] : null;
    const uciNextTwoMoves: [string, string] | null =
      index > 1 ? [uciMoves[index - 2], uciMoves[index - 1]] : null;

    if (
      isPerfectMove(
        lastPositionWinPercentage,
        positionWinPercentage,
        isWhiteMove,
        lastPositionAlternativeLineWinPercentage,
        fenTwoMovesAgo,
        uciNextTwoMoves
      )
    ) {
      return {
        ...rawPosition,
        opening: currentOpening,
        moveClassification: MoveClassification.Perfect,
      };
    }

    if (playedMove === prevPosition.bestMove) {
      return {
        ...rawPosition,
        opening: currentOpening,
        moveClassification: MoveClassification.Best,
      };
    }

    const moveClassification = withMaterial(
      getMoveBasicClassification(
        lastPositionWinPercentage,
        positionWinPercentage,
        isWhiteMove
      ),
      prevPosition.lines[0],
      rawPosition.lines[0],
      playedMove,
      fens[index - 1]
    );

    return {
      ...rawPosition,
      opening: currentOpening,
      moveClassification,
    };
  });

  return positions;
};

const getMoveBasicClassification = (
  lastPositionWinPercentage: number,
  positionWinPercentage: number,
  isWhiteMove: boolean
): MoveClassification => {
  const winPercentageDiff =
    (positionWinPercentage - lastPositionWinPercentage) *
    (isWhiteMove ? 1 : -1);

  if (winPercentageDiff < -20) return MoveClassification.Blunder;
  if (winPercentageDiff < -10) return MoveClassification.Mistake;
  if (winPercentageDiff < -5) return MoveClassification.Inaccuracy;
  if (winPercentageDiff < -2) return MoveClassification.Okay;
  return MoveClassification.Excellent;
};

// Once a game is decided, the winning chances hardly move whatever you do, so
// on their own they'd call giving the queen away "excellent". There, the pieces
// count too: a move that drops material the best move would have kept is okay at
// most, and an inaccuracy when it costs a piece and makes things clearly worse.
const DECIDED = 15; // winning chances under this, or over 100 minus this
const withMaterial = (
  label: MoveClassification,
  best: LineEval,
  after: LineEval,
  playedMove: string,
  fen: string
): MoveClassification => {
  if (
    label !== MoveClassification.Excellent &&
    label !== MoveClassification.Okay
  )
    return label;
  const chances = getLineWinPercentage(best);
  if (chances >= DECIDED && chances <= 100 - DECIDED) return label;

  const color = fen.split(" ")[1] === "w" ? "w" : "b";
  const before = scoreFor(best, color);
  const now = scoreFor(after, color);
  // A sacrifice that mates about as soon as the best move, or that holds off
  // mate as long as anything does, gives nothing away.
  if (now >= MATE && now >= before - 5) return label;
  if (before <= -MATE && now >= before) return label;

  // Dropped at once, and not won back later in the line.
  const played = [playedMove, ...after.pv];
  const later = settledGain(fen, played, color, 9);
  if (later === undefined) return label;
  const soon = settledGain(fen, played, color, 4) ?? later;
  if (soon > -2 || later > -2) return label;

  // The best move keeps more of it. Or the moved piece itself goes for a
  // smaller one, when the best move loses no more than that.
  const dropped = (settledGain(fen, best.pv, color, 9) ?? later) - later;
  const givenUp =
    now < before &&
    getIsGivenUp(fen, playedMove, after.pv[0]) &&
    (settledGain(fen, best.pv, color, 4) ?? 0) >= soon;
  if (dropped < 1 && !givenUp) return label;
  return dropped >= 3 && before - now >= 200
    ? MoveClassification.Inaccuracy
    : MoveClassification.Okay;
};

// The engine's score for one side, in centipawns. Mates lie past every other
// score, and a quicker one is further out.
const MATE = 9000;
const scoreFor = (line: LineEval, color: "w" | "b"): number => {
  const score = line.mate
    ? Math.sign(line.mate) * (10_000 - Math.abs(line.mate))
    : (line.cp ?? 0);
  return color === "w" ? score : -score;
};

const isSplendidMove = (
  lastPositionWinPercentage: number,
  positionWinPercentage: number,
  isWhiteMove: boolean,
  playedMove: string,
  bestLinePvToPlay: string[],
  fen: string,
  lastPositionAlternativeLineWinPercentage: number | undefined
): boolean => {
  if (!lastPositionAlternativeLineWinPercentage) return false;

  const winPercentageDiff =
    (positionWinPercentage - lastPositionWinPercentage) *
    (isWhiteMove ? 1 : -1);
  if (winPercentageDiff < -2) return false;

  const isPieceSacrifice = getIsPieceSacrifice(
    fen,
    playedMove,
    bestLinePvToPlay
  );
  // Or a piece left for the taking that the opponent had better not take.
  if (!isPieceSacrifice && !getIsPieceOffered(fen, playedMove)) return false;

  if (
    isLosingOrAlternateCompletelyWinning(
      positionWinPercentage,
      lastPositionAlternativeLineWinPercentage,
      isWhiteMove
    )
  ) {
    return false;
  }

  return true;
};

const isLosingOrAlternateCompletelyWinning = (
  positionWinPercentage: number,
  lastPositionAlternativeLineWinPercentage: number,
  isWhiteMove: boolean
): boolean => {
  const isLosing = isWhiteMove
    ? positionWinPercentage < 50
    : positionWinPercentage > 50;
  // Not the "only good move" when another move also wins easily (about +4.5
  // or better): a mate in one beside two other winning moves isn't a find.
  const isAlternateCompletelyWinning = isWhiteMove
    ? lastPositionAlternativeLineWinPercentage >= 85
    : lastPositionAlternativeLineWinPercentage <= 15;

  return isLosing || isAlternateCompletelyWinning;
};

const isPerfectMove = (
  lastPositionWinPercentage: number,
  positionWinPercentage: number,
  isWhiteMove: boolean,
  lastPositionAlternativeLineWinPercentage: number | undefined,
  fenTwoMovesAgo: string | null,
  uciMoves: [string, string] | null
): boolean => {
  if (!lastPositionAlternativeLineWinPercentage) return false;

  const winPercentageDiff =
    (positionWinPercentage - lastPositionWinPercentage) *
    (isWhiteMove ? 1 : -1);
  if (winPercentageDiff < -2) return false;

  if (
    fenTwoMovesAgo &&
    uciMoves &&
    isSimplePieceRecapture(fenTwoMovesAgo, uciMoves)
  )
    return false;

  if (
    isLosingOrAlternateCompletelyWinning(
      positionWinPercentage,
      lastPositionAlternativeLineWinPercentage,
      isWhiteMove
    )
  ) {
    return false;
  }

  const hasChangedGameOutcome = getHasChangedGameOutcome(
    lastPositionWinPercentage,
    positionWinPercentage,
    isWhiteMove
  );

  const isTheOnlyGoodMove = getIsTheOnlyGoodMove(
    positionWinPercentage,
    lastPositionAlternativeLineWinPercentage,
    isWhiteMove
  );

  return hasChangedGameOutcome || isTheOnlyGoodMove;
};

const getHasChangedGameOutcome = (
  lastPositionWinPercentage: number,
  positionWinPercentage: number,
  isWhiteMove: boolean
): boolean => {
  const winPercentageDiff =
    (positionWinPercentage - lastPositionWinPercentage) *
    (isWhiteMove ? 1 : -1);
  return (
    winPercentageDiff > 10 &&
    ((lastPositionWinPercentage < 50 && positionWinPercentage > 50) ||
      (lastPositionWinPercentage > 50 && positionWinPercentage < 50))
  );
};

const getIsTheOnlyGoodMove = (
  positionWinPercentage: number,
  lastPositionAlternativeLineWinPercentage: number,
  isWhiteMove: boolean
): boolean => {
  const winPercentageDiff =
    (positionWinPercentage - lastPositionAlternativeLineWinPercentage) *
    (isWhiteMove ? 1 : -1);
  return winPercentageDiff > 10;
};

// A review saved earlier, with its moves labelled by today's rules. The
// engine's numbers are all there, so nothing is analysed again.
export const withFreshLabels = (game: Chess, saved: GameEval): GameEval => {
  const { positions } = saved;
  if (positions.length < 2 || positions.length !== game.history().length + 1)
    return saved;
  try {
    const { fens, uciMoves } = getEvaluateGameParams(game);
    return {
      ...saved,
      positions: getMovesClassification(positions, uciMoves, fens),
    };
  } catch {
    return saved; // an old or damaged review: better its old labels than none
  }
};
