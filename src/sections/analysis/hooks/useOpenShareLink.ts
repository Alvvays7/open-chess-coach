import { getGameFromPgn } from "@/lib/chess";
import { getGameId, markWatched } from "@/lib/coachHistory";
import { saveOpenGame } from "@/lib/openGames";
import { decodeGame } from "@/lib/shareLink";
import { useRouter } from "next/router";
import { useEffect, useRef } from "react";
import { useLoadPgn } from "./useLoadPgn";

// Opens a game someone shared with "Copy link": /?pgn=<game>&side=b.
export const useOpenShareLink = () => {
  const router = useRouter();
  const loadPgn = useLoadPgn();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const code = router.query.pgn;
    if (typeof code !== "string" || handled.current === code) return;
    handled.current = code;
    const whiteAtBottom = router.query.side !== "b";
    decodeGame(code)
      .then((pgn) => {
        const game = getGameFromPgn(pgn);
        loadPgn(game, whiteAtBottom);
        const id = getGameId(game);
        // Someone else's game, unless you say otherwise.
        markWatched(id);
        saveOpenGame({ id, pgn: game.pgn(), whiteAtBottom });
        router.replace({ pathname: "/", query: { game: id } }, undefined, {
          shallow: true,
        });
      })
      .catch(() =>
        router.replace(
          { pathname: "/", query: { missing: "broken" } },
          undefined,
          { shallow: true }
        )
      );
  }, [router, loadPgn]);
};
