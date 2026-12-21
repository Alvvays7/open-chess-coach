import { useChessActions } from "@/hooks/useChessActions";
import { findRecord, getGameId } from "@/lib/coachHistory";
import { saveOpenGame } from "@/lib/openGames";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { useEffect, useRef } from "react";
import { boardAtom } from "../states";
import { useLoadPgn } from "./useLoadPgn";

// Opens one of your saved games at a given move: /?review=<id>&ply=<n>.
// Used by the roadmap's "From your games" links.
export const useOpenReviewLink = () => {
  const router = useRouter();
  const loadPgn = useLoadPgn();
  const { goToMove } = useChessActions(boardAtom);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const id = router.query.review;
    if (typeof id !== "string" || handled.current === id) return;
    handled.current = id;
    // Gone from your stats (or never there): say so on the home page
    // instead of opening an empty review.
    const missing = () =>
      router.replace(
        { pathname: "/", query: { missing: "review" } },
        undefined,
        { shallow: true }
      );
    const record = findRecord(id);
    if (!record?.pgn) {
      missing();
      return;
    }
    const game = new Chess();
    try {
      game.loadPgn(record.pgn);
    } catch {
      missing();
      return;
    }
    loadPgn(game, record.student === "w");
    const ply = Number(router.query.ply);
    if (ply > 0) goToMove(ply, game);
    // Give the game its own address, so refresh and Back work.
    const gameId = getGameId(game);
    saveOpenGame({
      id: gameId,
      pgn: game.pgn(),
      whiteAtBottom: record.student === "w",
    });
    router.replace({ pathname: "/", query: { game: gameId } }, undefined, {
      shallow: true,
    });
  }, [router, loadPgn, goToMove]);
};
