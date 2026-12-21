import { getGameFromPgn } from "@/lib/chess";
import { getGameId } from "@/lib/coachHistory";
import { saveOpenGame } from "@/lib/openGames";
import { decodeGame } from "@/lib/shareLink";
import { useRouter } from "next/router";
import { useEffect, useRef } from "react";
import { useLoadPgn } from "./useLoadPgn";

// Opens a game someone shared with "Copy link": /#pgn=<game>&side=b (older
// links: /?pgn=…).
export const useOpenShareLink = () => {
  const router = useRouter();
  const loadPgn = useLoadPgn();
  const handled = useRef<string | null>(null);

  // A "#" link: move the game to where the rest of the app looks for it.
  // This only rewrites the address bar; nothing is sent anywhere.
  useEffect(() => {
    if (!router.isReady) return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const code = hash.get("pgn");
    if (!code) return;
    const query: Record<string, string> = { pgn: code };
    if (hash.get("side") === "b") query.side = "b";
    router.replace({ pathname: "/", query }, undefined, { shallow: true });
  }, [router]);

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
