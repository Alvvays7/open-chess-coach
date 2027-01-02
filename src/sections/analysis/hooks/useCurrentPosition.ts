import {
  boardAtom,
  currentPositionAtom,
  engineDepthAtom,
  engineMultiPvAtom,
  gameAtom,
  gameEvalAtom,
  savedEvalsAtom,
} from "@/sections/analysis/states";
import { CurrentPosition, PositionEval } from "@/types/eval";
import { useAtom, useAtomValue } from "jotai";
import { useEffect } from "react";
import {
  getEvaluateGameParams,
  getIsStalemate,
  getWhoIsCheckmated,
} from "@/lib/chess";
import { finishedEval } from "@/lib/engine/helpers/parseResults";
import { getMovesClassification } from "@/lib/engine/helpers/moveClassification";
import { openings } from "@/data/openings";
import { UciEngine } from "@/lib/engine/uciEngine";

export const useCurrentPosition = (engine: UciEngine | null) => {
  const [currentPosition, setCurrentPosition] = useAtom(currentPositionAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  // Moves you try are judged at the review's own depth, so they're compared
  // with the game's moves on the same terms even after the setting changes.
  const settingsDepth = useAtomValue(engineDepthAtom);
  const depth = gameEval?.settings?.depth ?? settingsDepth;
  const multiPv = useAtomValue(engineMultiPvAtom);
  const [savedEvals, setSavedEvals] = useAtom(savedEvalsAtom);

  useEffect(() => {
    const boardHistory = board.history({ verbose: true });
    const position: CurrentPosition = {
      lastMove: boardHistory.at(-1),
    };

    const gameHistory = game.history();
    const gameVerbose = game.history({ verbose: true });
    const gameFens = [
      gameVerbose[0]?.before ?? game.fen(),
      ...gameVerbose.map((m) => m.after),
    ];

    if (
      boardHistory.length <= gameHistory.length &&
      gameHistory.slice(0, boardHistory.length).join() ===
        boardHistory.map((m) => m.san).join()
    ) {
      position.currentMoveIdx = boardHistory.length;

      if (gameEval) {
        const evalIndex = boardHistory.length;

        position.eval = {
          ...gameEval.positions[evalIndex],
          lines: gameEval.positions[evalIndex].lines.slice(0, multiPv),
        };
        position.lastEval =
          evalIndex > 0
            ? {
                ...gameEval.positions[evalIndex - 1],
                lines: gameEval.positions[evalIndex - 1].lines.slice(
                  0,
                  multiPv
                ),
              }
            : undefined;
      }
    }

    if (!position.eval?.opening) {
      for (const move of boardHistory.slice().reverse()) {
        const moveFen = move.after.split(" ")[0];
        const opening = openings.find((opening) => opening.fen === moveFen);
        if (opening) {
          position.opening = opening.name;
          break;
        }
      }
    }

    setCurrentPosition(position);

    // Set when the board moves on. An evaluation still running for the old
    // board must then stop: it would start engine work that cuts off the new
    // one, and write its results over the new position's.
    let cancelled = false;

    if (!position.eval && engine?.getIsReady() && engine.name) {
      const getFenEngineEval = async (
        fen: string,
        setPartialEval?: (positionEval: PositionEval) => void
      ) => {
        if (cancelled || !engine.getIsReady()) {
          throw new Error("Engine not ready");
        }
        // The game is over here: nothing to search, but still an answer, or
        // the coach would wait for one forever.
        const checkmated = getWhoIsCheckmated(fen);
        if (checkmated || getIsStalemate(fen))
          return finishedEval(checkmated ?? undefined);
        // A position from the game: use the review's own evaluation, so an
        // explored move is judged on the same numbers the review showed.
        const gameIdx = gameFens.indexOf(fen);
        if (gameEval && gameIdx !== -1 && gameEval.positions[gameIdx]) {
          const positionEval: PositionEval = {
            ...gameEval.positions[gameIdx],
            lines: gameEval.positions[gameIdx].lines.slice(0, multiPv),
          };
          if (positionEval.lines.length) {
            setPartialEval?.(positionEval);
            return positionEval;
          }
        }
        const savedEval = savedEvals[fen];
        if (
          savedEval &&
          savedEval.engine === engine.name &&
          (savedEval.lines?.length ?? 0) >= multiPv &&
          (savedEval.lines[0].depth ?? 0) >= depth
        ) {
          const positionEval: PositionEval = {
            ...savedEval,
            lines: savedEval.lines.slice(0, multiPv),
          };
          setPartialEval?.(positionEval);
          return positionEval;
        }

        // Local engine only, at the review's depth: the move is judged by
        // comparing two evaluations, so both must come from the same source.
        let rawPositionEval = await engine.evaluatePositionWithUpdate({
          fen,
          depth,
          multiPv,
          setPartialEval,
          useCloud: false,
        });
        if (cancelled) throw new Error("Board changed");
        // Nothing usable came back (the job was cut off): try once more.
        if (!rawPositionEval.lines.length) {
          rawPositionEval = await engine.evaluatePositionWithUpdate({
            fen,
            depth,
            multiPv,
            setPartialEval,
            useCloud: false,
          });
          if (cancelled) throw new Error("Board changed");
        }
        if (!rawPositionEval.lines.length) throw new Error("No evaluation");

        setSavedEvals((prev) => ({
          ...prev,
          [fen]: { ...rawPositionEval, engine: engine.name },
        }));

        return rawPositionEval;
      };

      const getPositionEval = async () => {
        const setPartialEval = (positionEval: PositionEval) => {
          if (cancelled || !positionEval.lines.length) return;
          setCurrentPosition({ ...position, eval: positionEval });
        };
        const rawPositionEval = await getFenEngineEval(
          board.fen(),
          setPartialEval
        );

        if (boardHistory.length === 0) return;

        const params = getEvaluateGameParams(board);
        const fens = params.fens.slice(board.turn() === "w" ? -3 : -4);
        const uciMoves = params.uciMoves.slice(board.turn() === "w" ? -2 : -3);

        const lastRawEval = await getFenEngineEval(fens.slice(-2)[0]);
        if (cancelled) return;
        const rawPositions: PositionEval[] = fens.map((_, idx) => {
          if (idx === fens.length - 2) return lastRawEval;
          if (idx === fens.length - 1) return rawPositionEval;
          return {
            lines: [
              {
                pv: [],
                depth: 0,
                multiPv: 1,
                cp: 1,
              },
            ],
          };
        });

        const positionsWithMoveClassification = getMovesClassification(
          rawPositions,
          uciMoves,
          fens
        );

        setCurrentPosition({
          ...position,
          eval: positionsWithMoveClassification.slice(-1)[0],
          lastEval: positionsWithMoveClassification.slice(-2)[0],
        });
      };

      getPositionEval().catch(() => {
        // Cut off by a board change, or the engine stopped: the next
        // position starts its own evaluation.
      });
    }

    return () => {
      cancelled = true;
      if (engine?.getIsReady()) {
        engine?.stopAllCurrentJobs();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameEval, board, game, engine, depth, multiPv]);

  return currentPosition;
};
