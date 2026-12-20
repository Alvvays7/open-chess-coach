// Keeps the open game in the address bar as /?game=<id>.
// - Opening a game adds a history step, so Back returns to where you were.
// - Refreshing (or Back/Forward to another game) reopens it from this browser.
// - Going back to the plain home page closes the game.
import { getGameId } from "@/lib/coachHistory";
import { getGameFromPgn } from "@/lib/chess";
import { findOpenGame, saveOpenGame } from "@/lib/openGames";
import { useChessActions } from "@/hooks/useChessActions";
import { useAtomValue, useSetAtom } from "jotai";
import { useRouter } from "next/router";
import { useEffect, useRef } from "react";
import {
  boardAtom,
  boardOrientationAtom,
  gameAtom,
  gameEvalAtom,
} from "../states";
import { useLoadPgn } from "./useLoadPgn";

export const useGameInUrl = () => {
  const router = useRouter();
  const game = useAtomValue(gameAtom);
  const whiteAtBottom = useAtomValue(boardOrientationAtom);
  const loadPgn = useLoadPgn();
  const { reset: resetGame } = useChessActions(gameAtom);
  const { reset: resetBoard } = useChessActions(boardAtom);
  const setEval = useSetAtom(gameEvalAtom);

  const currentId = game.history().length ? getGameId(game) : undefined;
  const syncedId = useRef<string | undefined>(undefined);
  const prevParam = useRef<string | undefined>(undefined);
  const mounted = useRef(false);
  const param =
    typeof router.query.game === "string" ? router.query.game : undefined;

  // A new game was opened: give it its own address.
  useEffect(() => {
    if (!router.isReady) return;
    // Arriving here (e.g. from the Review tab) with a game already open:
    // put it in the address without adding a history step.
    const firstRun = !mounted.current;
    mounted.current = true;
    if (currentId === syncedId.current) return;
    syncedId.current = currentId;
    // The review and share links set the address themselves.
    if (!currentId || router.query.review || router.query.pgn) return;
    saveOpenGame({ id: currentId, pgn: game.pgn(), whiteAtBottom });
    if (param === currentId) return;
    // Coming from another kind of link (a Lichess id, a saved game): replace
    // it, so Back doesn't load the same game again.
    const replace =
      firstRun || !!(router.query.lichessGameId || router.query.gameId);
    const url = { pathname: "/", query: { game: currentId } };
    if (replace) router.replace(url, undefined, { shallow: true });
    else router.push(url, undefined, { shallow: true });
    // Only when the game itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, router.isReady]);

  // The address changed (Back, Forward, refresh): follow it.
  useEffect(() => {
    if (!router.isReady) return;
    const prev = prevParam.current;
    prevParam.current = param;
    if (param && param !== currentId) {
      const saved = findOpenGame(param);
      if (!saved) {
        // A link copied from someone else's address bar: this browser
        // doesn't have that game. Say so on the home page.
        router.replace(
          { pathname: "/", query: { missing: "game" } },
          undefined,
          {
            shallow: true,
          }
        );
        return;
      }
      try {
        const g = getGameFromPgn(saved.pgn);
        syncedId.current = param;
        loadPgn(g, saved.whiteAtBottom);
      } catch {
        router.replace("/", undefined, { shallow: true });
      }
      return;
    }
    const otherLink =
      router.query.lichessGameId ||
      router.query.gameId ||
      router.query.review ||
      router.query.pgn;
    if (!param && prev && currentId && !otherLink) {
      // Back to the home page: close the game.
      syncedId.current = undefined;
      setEval(undefined);
      resetGame();
      resetBoard();
    }
    // Only when the address changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [param, router.isReady]);
};
