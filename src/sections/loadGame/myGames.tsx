// Your recent games from Chess.com and Lichess, one click to review.
// Asks for your usernames the first time.
import GameRow from "@/components/gameRow";
import { VISUALLY_HIDDEN } from "@/components/pageTitle";
import { useMyGames } from "@/hooks/useMyGames";
import { getGameFromPgn } from "@/lib/chess";
import { findRecord, getGameId, resultFor } from "@/lib/coachHistory";
import { CARD } from "@/theme";
import { Icon } from "@iconify/react";
import { Box, Button, Skeleton, Stack, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import BatchReview from "./batchReview";
import ConnectForm from "./connectForm";
import MyGamesProblems from "./myGamesProblems";

interface Props {
  onPick: (game: Chess, whiteAtBottom: boolean) => void;
  flat?: boolean; // no card around it: it's already inside a window
  quiet?: boolean; // the page has a more important button
}

const PAGE = 8;

const timeAgo = (ts?: number) => {
  if (!ts) return "";
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
};

export default function MyGames({ onPick, flat, quiet }: Props) {
  const my = useMyGames();
  const { accounts, connected, names, games, historyTick } = my;
  const [editing, setEditing] = useState(false);
  const [shown, setShown] = useState(PAGE);

  // Arriving from "Add my username" on another page (/#my-games): bring the
  // form into view and put the cursor in it.
  useEffect(() => {
    if (window.location.hash !== "#my-games") return;
    const t = setTimeout(() => {
      const el = document.getElementById("my-games");
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const target =
        el.querySelector<HTMLElement>("input") ??
        el.querySelector<HTMLElement>("button");
      target?.focus({ preventScroll: true });
    }, 300);
    return () => clearTimeout(t);
  }, []);

  // Which of these games are already counted on the coach.
  const reviewed = useMemo(() => {
    const set = new Set<string>();
    for (const g of games?.slice(0, shown) ?? []) {
      try {
        if (findRecord(getGameId(getGameFromPgn(g.pgn)))) set.add(g.id);
      } catch {
        /* skip unreadable PGN */
      }
    }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games, shown, historyTick]);

  const card = flat ? { width: "100%" } : CARD;

  if (!connected || editing) {
    return (
      <Box sx={card} id="my-games">
        <ConnectForm
          initial={accounts}
          onDone={() => setEditing(false)}
          onCancel={connected ? () => setEditing(false) : undefined}
        />
      </Box>
    );
  }

  return (
    <Box sx={card} id="my-games">
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        gap={1}
      >
        <Typography fontSize="0.875rem" color="text.secondary" noWrap>
          {names}
        </Typography>
        <Stack direction="row" gap={0.5} flexShrink={0}>
          <Button
            size="small"
            color="inherit"
            onClick={my.refresh}
            startIcon={<Icon icon="mdi:refresh" />}
            disabled={my.refreshing}
            sx={{ color: "text.secondary" }}
          >
            {my.refreshing && games ? "Refreshing…" : "Refresh"}
          </Button>
          <Button
            size="small"
            color="inherit"
            onClick={() => setEditing(true)}
            sx={{ color: "text.secondary" }}
          >
            Change
          </Button>
        </Stack>
      </Stack>

      {my.loading && (
        // Rows shaped like the games about to appear, instead of a spinner.
        <Stack aria-busy role="status">
          <span style={VISUALLY_HIDDEN}>Loading your games…</span>
          {[0, 1, 2].map((i) => (
            <Stack
              key={i}
              direction="row"
              alignItems="center"
              gap={1.25}
              px={1}
              py={1}
              aria-hidden
            >
              <Skeleton variant="rounded" width={22} height={22} />
              <Box sx={{ flex: 1 }}>
                <Skeleton
                  width={`${48 - i * 8}%`}
                  sx={{ fontSize: "0.875rem" }}
                />
                <Skeleton width="30%" sx={{ fontSize: "0.75rem" }} />
              </Box>
            </Stack>
          ))}
        </Stack>
      )}
      <MyGamesProblems my={my} onFix={() => setEditing(true)} />
      <Box role="status">
        {my.note && (
          <Typography fontSize="0.875rem" color="text.secondary" py={1}>
            {my.note}
          </Typography>
        )}
      </Box>
      {!!games?.length && (
        <BatchReview games={games} historyTick={historyTick} quiet={quiet} />
      )}
      {games && games.length === 0 && (
        <Typography fontSize="0.875rem" color="text.secondary" py={1}>
          No recent games found. Play a game and press Refresh.
        </Typography>
      )}

      <Stack>
        {games?.slice(0, shown).map((g) => {
          const opponent = g.mySide === "w" ? g.black : g.white;
          return (
            <GameRow
              key={`${g.source}-${g.id}`}
              result={resultFor(g.result, g.mySide)}
              title={`vs ${opponent.name}`}
              rating={opponent.rating}
              details={[
                g.source === "chesscom" ? "Chess.com" : "Lichess",
                g.timeControl,
                timeAgo(g.timestamp),
              ]
                .filter(Boolean)
                .join(" · ")}
              reviewed={reviewed.has(g.id)}
              onClick={() => {
                try {
                  onPick(getGameFromPgn(g.pgn), g.mySide === "w");
                } catch {
                  /* unreadable PGN */
                }
              }}
            />
          );
        })}
      </Stack>

      {games && games.length > shown && (
        <Button
          size="small"
          color="inherit"
          onClick={() => setShown((s) => s + PAGE)}
          sx={{ mt: 0.5, color: "text.secondary" }}
        >
          Show more
        </Button>
      )}
    </Box>
  );
}
