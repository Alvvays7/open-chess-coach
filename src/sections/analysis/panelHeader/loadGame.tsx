import { PGN_SITE } from "@/branding";
import NewGameDialog from "../../loadGame/loadGameDialog";
import PgnDropBox from "../../loadGame/pgnDropBox";
import { useCallback, useEffect, useMemo } from "react";
import { useChessActions } from "@/hooks/useChessActions";
import {
  boardAtom,
  boardOrientationAtom,
  evaluationProgressAtom,
  gameAtom,
  gameEvalAtom,
  reviewDialogAtom,
} from "../states";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { GameEval } from "@/types/eval";
import { withFreshLabels } from "@/lib/engine/helpers/moveClassification";
import { fetchLichessGame } from "@/lib/lichess";

export default function LoadGame() {
  const router = useRouter();
  const game = useAtomValue(gameAtom);
  const { setPgn: setGamePgn } = useChessActions(gameAtom);
  const { resetToStartingPosition: resetBoard } = useChessActions(boardAtom);
  const { gameFromUrl, gameFromUrlMissing } = useGameDatabase();
  const setEval = useSetAtom(gameEvalAtom);
  const setBoardOrientation = useSetAtom(boardOrientationAtom);
  const evaluationProgress = useAtomValue(evaluationProgressAtom);

  const [dialog, setDialog] = useAtom(reviewDialogAtom);

  const joinedGameHistory = useMemo(() => game.history().join(), [game]);

  const resetAndSetGamePgn = useCallback(
    (pgn: string, orientation?: boolean, gameEval?: GameEval) => {
      const gameFromPgn = new Chess();
      gameFromPgn.loadPgn(pgn);
      if (joinedGameHistory === gameFromPgn.history().join()) return;

      resetBoard(pgn);
      setEval(gameEval && withFreshLabels(gameFromPgn, gameEval));
      setGamePgn(pgn);
      setBoardOrientation(orientation ?? true);
    },
    [joinedGameHistory, resetBoard, setGamePgn, setEval, setBoardOrientation]
  );

  const { lichessGameId, orientation: orientationParam } = router.query;

  useEffect(() => {
    // A link that leads nowhere goes back home with a message, instead of
    // leaving an empty review.
    const missing = (kind: string) =>
      router.replace({ pathname: "/", query: { missing: kind } }, undefined, {
        shallow: true,
      });
    const handleLichess = async (id: string) => {
      const res = await fetchLichessGame(id);
      if (typeof res === "string") {
        try {
          resetAndSetGamePgn(res, orientationParam !== "black");
          return;
        } catch {
          // unreadable game: fall through
        }
      }
      missing("lichess");
    };

    if (gameFromUrlMissing) {
      missing("saved");
      return;
    }

    if (gameFromUrl) {
      const orientation = !(
        (gameFromUrl.site === PGN_SITE ||
          gameFromUrl.site === "Chesskit.org") &&
        gameFromUrl.black.name === "You"
      );
      resetAndSetGamePgn(gameFromUrl.pgn, orientation, gameFromUrl.eval);
    } else if (typeof lichessGameId === "string" && !!lichessGameId) {
      handleLichess(lichessGameId);
    }
    // router is stable enough here; its changes come through the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    gameFromUrl,
    gameFromUrlMissing,
    lichessGameId,
    orientationParam,
    resetAndSetGamePgn,
  ]);

  useEffect(() => {
    const eventHandler = (event: MessageEvent) => {
      try {
        if (!event?.data?.pgn) return;
        const { pgn, orientation } = event.data as {
          pgn: string;
          orientation?: "white" | "black";
        };
        resetAndSetGamePgn(pgn, orientation !== "black");
      } catch (error) {
        console.error("Error processing message event:", error);
      }
    };
    window.addEventListener("message", eventHandler);

    return () => {
      window.removeEventListener("message", eventHandler);
    };
  }, [resetAndSetGamePgn]);

  const isGameLoaded =
    gameFromUrl !== undefined ||
    (!!game.getHeaders().White && game.getHeaders().White !== "?") ||
    game.history().length > 0;

  const loadNewGame = async (newGame: Chess, whiteAtBottom = true) => {
    // Drop a Lichess or saved-game link; a ?game= address is updated by
    // useGameInUrl once the new game is open.
    if (router.query.lichessGameId || router.query.gameId) {
      await router.replace(
        {
          query: {},
          pathname: router.pathname,
        },
        undefined,
        { shallow: true, scroll: false }
      );
    }
    resetAndSetGamePgn(newGame.pgn(), whiteAtBottom);
  };

  if (evaluationProgress) return null;

  if (!isGameLoaded) return <PgnDropBox onGame={loadNewGame} />;

  return (
    <NewGameDialog
      open={dialog === "load"}
      onClose={() => setDialog(null)}
      setGame={loadNewGame}
    />
  );
}
