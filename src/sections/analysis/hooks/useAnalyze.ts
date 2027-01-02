import {
  engineDepthAtom,
  engineMultiPvAtom,
  engineNameAtom,
  engineWorkersNbAtom,
  evaluationProgressAtom,
  gameAtom,
  gameEvalAtom,
  engineFailedAtom,
  reviewFailedAtom,
  savedEvalsAtom,
} from "../states";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { getEvaluateGameParams } from "@/lib/chess";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useEngine } from "@/hooks/useEngine";
import { GameEval, SavedEvals } from "@/types/eval";
import { useEffect, useCallback, useRef, useState } from "react";
import { getGameId } from "@/lib/coachHistory";
import { withFreshLabels } from "@/lib/engine/helpers/moveClassification";
import { loadEval, saveEval } from "@/lib/evalCache";
import { usePlayersData } from "@/hooks/usePlayersData";
import { useCurrentPosition } from "./useCurrentPosition";

// Reviews the game, by itself when one opens. Runs the engine for the whole
// page: use it in one place only.
export const useAnalyze = () => {
  const engineName = useAtomValue(engineNameAtom);
  // Bumped to drop a review that's still running when another game opens.
  const [engineRun, setEngineRun] = useState(0);
  const { engine, failed, retry } = useEngine(engineName, engineRun);
  const setEngineFailed = useSetAtom(engineFailedAtom);
  useEffect(() => setEngineFailed(failed), [failed, setEngineFailed]);
  const runningIdRef = useRef<string | null>(null);
  useCurrentPosition(engine);
  const engineWorkersNb = useAtomValue(engineWorkersNbAtom);
  const [evaluationProgress, setEvaluationProgress] = useAtom(
    evaluationProgressAtom
  );
  const [reviewFailed, setReviewFailed] = useAtom(reviewFailedAtom);
  const engineDepth = useAtomValue(engineDepthAtom);
  const engineMultiPv = useAtomValue(engineMultiPvAtom);
  const { setGameEval, gameFromUrl } = useGameDatabase();
  const [gameEval, setEval] = useAtom(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const setSavedEvals = useSetAtom(savedEvalsAtom);
  const { white, black } = usePlayersData(gameAtom);

  // A game reviewed before opens from the saved analysis instead.
  const gameId = game.history().length ? getGameId(game) : "";
  const [checkedId, setCheckedId] = useState("");
  // True while the saved analysis is being looked up. A ref, so the
  // auto-analyze effect below sees it in the same render.
  const checkingRef = useRef(false);
  const hasEval = !!gameEval;
  useEffect(() => {
    setReviewFailed(false);
    if (runningIdRef.current && runningIdRef.current !== gameId) {
      runningIdRef.current = null;
      setEvaluationProgress(0);
      setEngineRun((n) => n + 1);
    }
    if (!gameId || gameEval) {
      setCheckedId(gameId);
      return;
    }
    // Look it up again even when it's the same game: reopening the game
    // that's already open (a link from the Coach or Practice page) clears
    // its analysis.
    checkingRef.current = true;
    setCheckedId("");
    let live = true;
    loadEval(gameId, {
      engine: engineName,
      depth: engineDepth,
      multiPv: engineMultiPv,
    }).then((saved) => {
      if (!live) return;
      checkingRef.current = false;
      if (saved && saved.positions.length === game.history().length + 1)
        setEval(withFreshLabels(game, saved));
      setCheckedId(gameId);
    });
    return () => {
      live = false;
      checkingRef.current = false;
    };
    // When another game is opened, or this one's analysis is cleared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, hasEval]);

  const readyToAnalyse =
    engine?.getIsReady() && game.history().length > 0 && !evaluationProgress;

  const handleAnalyze = useCallback(async () => {
    const params = getEvaluateGameParams(game);
    if (
      !engine?.getIsReady() ||
      params.fens.length === 0 ||
      evaluationProgress
    ) {
      return;
    }

    const id = getGameId(game);
    runningIdRef.current = id;
    setReviewFailed(false);
    let newGameEval: GameEval;
    try {
      newGameEval = await engine.evaluateGame({
        ...params,
        depth: engineDepth,
        multiPv: engineMultiPv,
        setEvaluationProgress,
        playersRatings: {
          white: white?.rating,
          black: black?.rating,
        },
        workersNb: engineWorkersNb,
      });
    } catch (e) {
      console.error("The review stopped", e);
      if (runningIdRef.current !== id) return;
      // Get a fresh engine ready, for when the student presses Analyze.
      runningIdRef.current = null;
      setReviewFailed(true);
      setEvaluationProgress(0);
      setEngineRun((n) => n + 1);
      return;
    }

    // Another game was opened meanwhile: keep this analysis for later, but
    // don't show it on the wrong game.
    if (runningIdRef.current !== id) {
      saveEval(id, newGameEval);
      return;
    }
    runningIdRef.current = null;
    setEval(newGameEval);
    setEvaluationProgress(0);
    saveEval(id, newGameEval);

    if (gameFromUrl) {
      setGameEval(gameFromUrl.id, newGameEval);
    }

    const gameSavedEvals: SavedEvals = params.fens.reduce((acc, fen, idx) => {
      acc[fen] = { ...newGameEval.positions[idx], engine: engineName };
      return acc;
    }, {} as SavedEvals);
    setSavedEvals((prev) => ({
      ...prev,
      ...gameSavedEvals,
    }));
  }, [
    engine,
    engineName,
    engineWorkersNb,
    game,
    engineDepth,
    engineMultiPv,
    evaluationProgress,
    setEvaluationProgress,
    setReviewFailed,
    setEval,
    gameFromUrl,
    setGameEval,
    setSavedEvals,
    white.rating,
    black.rating,
  ]);

  useEffect(() => {
    setEvaluationProgress(0);
  }, [engine, setEvaluationProgress]);

  // Automatically analyze when a new game is loaded and ready to analyze. Not
  // after a crash, or a game that crashes the engine would do it forever.
  useEffect(() => {
    if (
      !gameEval &&
      !reviewFailed &&
      readyToAnalyse &&
      checkedId === gameId &&
      !checkingRef.current
    ) {
      handleAnalyze();
    }
  }, [
    gameEval,
    reviewFailed,
    readyToAnalyse,
    handleAnalyze,
    checkedId,
    gameId,
  ]);

  // Without an engine, Analyze loads it again and the review follows by itself.
  if (failed && gameId)
    return {
      analyze: () => {
        setReviewFailed(false);
        retry();
      },
      ready: true,
    };
  return { analyze: handleAnalyze, ready: !!readyToAnalyse };
};
