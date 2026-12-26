import { VISUALLY_HIDDEN } from "@/components/pageTitle";
// Your recent games from Chess.com and Lichess, one click to review.
// Asks for your usernames the first time.
import { findRecord, getGameId, HISTORY_EVENT } from "@/lib/coachHistory";
import { getGameFromPgn } from "@/lib/chess";
import {
  ACCOUNTS_EVENT,
  fetchMyGames,
  MyGamesError,
  hasAccounts,
  loadAccounts,
  MyAccounts,
  MyGame,
  saveAccounts,
} from "@/lib/myAccounts";
import { Icon } from "@iconify/react";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { Chess } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import BatchReview from "./batchReview";

interface Props {
  onPick: (game: Chess, whiteAtBottom: boolean) => void;
}

const PAGE = 8;

const myResult = (g: MyGame): "win" | "loss" | "draw" | undefined => {
  if (g.result === "1/2-1/2") return "draw";
  if (g.result === "1-0") return g.mySide === "w" ? "win" : "loss";
  if (g.result === "0-1") return g.mySide === "b" ? "win" : "loss";
  return undefined;
};

const RESULT_STYLE = {
  win: { label: "W", color: "#5B8A3C" },
  loss: { label: "L", color: "#C0504D" },
  draw: { label: "D", color: "#8A8A85" },
};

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

export function ConnectForm({
  initial,
  onDone,
  onCancel,
  bare,
  submitLabel = "Show my games",
}: {
  initial: MyAccounts;
  onDone: () => void;
  onCancel?: () => void;
  bare?: boolean; // no heading: the page around it already explains
  submitLabel?: string;
}) {
  const [chesscom, setChesscom] = useState(initial.chesscom ?? "");
  const [lichess, setLichess] = useState(initial.lichess ?? "");
  const canSave = !!(chesscom.trim() || lichess.trim());

  return (
    <Box
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave) return;
        saveAccounts({ chesscom, lichess });
        onDone();
      }}
    >
      {!bare && (
        <>
          <Typography fontWeight={600} fontSize="0.95rem">
            Review your own games in one click
          </Typography>
          <Typography fontSize="0.85rem" color="text.secondary" mb={1.5}>
            Add your username and your recent games show up here. They also
            count on your coach and roadmap automatically.
          </Typography>
        </>
      )}
      {/* Wraps instead of squeezing: the button drops to its own line. */}
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <TextField
          size="small"
          label="Chess.com username"
          value={chesscom}
          onChange={(e) => setChesscom(e.target.value)}
          autoComplete="off"
          sx={{ flex: "1 1 180px" }}
        />
        <TextField
          size="small"
          label="Lichess username"
          value={lichess}
          onChange={(e) => setLichess(e.target.value)}
          autoComplete="off"
          sx={{ flex: "1 1 180px" }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={!canSave}
          sx={{ flex: "1 0 auto" }}
        >
          {submitLabel}
        </Button>
      </Stack>
      {onCancel && (
        <Button size="small" color="inherit" onClick={onCancel} sx={{ mt: 1 }}>
          Cancel
        </Button>
      )}
    </Box>
  );
}

export default function MyGames({ onPick }: Props) {
  const [accounts, setAccounts] = useState<MyAccounts>({});
  const [editing, setEditing] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [historyTick, setHistoryTick] = useState(0);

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

  useEffect(() => {
    const refresh = () => setAccounts(loadAccounts());
    refresh();
    const tick = () => setHistoryTick((t) => t + 1);
    window.addEventListener(ACCOUNTS_EVENT, refresh);
    window.addEventListener(HISTORY_EVENT, tick);
    return () => {
      window.removeEventListener(ACCOUNTS_EVENT, refresh);
      window.removeEventListener(HISTORY_EVENT, tick);
    };
  }, []);

  const connected = hasAccounts(accounts);
  const query = useQuery({
    queryKey: ["my-games", accounts],
    queryFn: () => fetchMyGames(accounts),
    enabled: connected,
    staleTime: 2 * 60 * 1000,
    // A wrong username won't fix itself; a dropped connection might.
    retry: (n, e) =>
      !(e instanceof MyGamesError && e.kind === "not-found") && n < 1,
  });
  const games = query.data?.games;
  const failed = query.data?.failed ?? [];
  const unreachable = query.data?.unreachable ?? [];
  const errorKind =
    query.error instanceof MyGamesError ? query.error.kind : "offline";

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
  }, [query.data, shown, historyTick]);

  const card = {
    width: "100%",
    p: 2,
    borderRadius: "14px",
    border: 1,
    borderColor: "divider",
    bgcolor: "background.paper",
  };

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

  const names = [
    accounts.chesscom && `${accounts.chesscom} on Chess.com`,
    accounts.lichess && `${accounts.lichess} on Lichess`,
  ]
    .filter(Boolean)
    .join(" and ");

  return (
    <Box sx={card} id="my-games">
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        mb={1}
        gap={1}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600} fontSize="0.95rem">
            Your recent games
          </Typography>
          <Typography fontSize="0.78rem" color="text.secondary" noWrap>
            {names}
          </Typography>
        </Box>
        <Stack direction="row" gap={0.5} flexShrink={0}>
          <Button
            size="small"
            color="inherit"
            onClick={() => query.refetch()}
            startIcon={<Icon icon="mdi:refresh" />}
            disabled={query.isFetching}
            sx={{ color: "text.secondary" }}
          >
            {query.isFetching && games ? "Refreshing…" : "Refresh"}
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

      {query.isLoading && (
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
              py={0.9}
              aria-hidden
            >
              <Skeleton variant="rounded" width={22} height={22} />
              <Box sx={{ flex: 1 }}>
                <Skeleton
                  width={`${48 - i * 8}%`}
                  sx={{ fontSize: "0.88rem" }}
                />
                <Skeleton width="30%" sx={{ fontSize: "0.75rem" }} />
              </Box>
            </Stack>
          ))}
        </Stack>
      )}
      {query.isError && games && (
        <Alert
          severity="info"
          sx={{ mt: 1, mb: 1 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => query.refetch()}
            >
              Try again
            </Button>
          }
        >
          {errorKind === "not-found"
            ? (query.error as Error).message
            : "Couldn't refresh just now, so these are your games from before. Check your connection and try again."}
        </Alert>
      )}
      {query.isError && !games && (
        <Alert
          severity="warning"
          sx={{ mt: 1 }}
          action={
            errorKind === "offline" ? (
              <Button
                color="inherit"
                size="small"
                onClick={() => query.refetch()}
              >
                Try again
              </Button>
            ) : (
              <Button
                color="inherit"
                size="small"
                onClick={() => setEditing(true)}
              >
                Fix it
              </Button>
            )
          }
        >
          {(query.error as Error).message}
        </Alert>
      )}
      {!query.isError && unreachable.length > 0 && (
        <Alert
          severity="info"
          sx={{ mt: 1, mb: 1 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => query.refetch()}
            >
              Try again
            </Button>
          }
        >
          Couldn&apos;t reach {unreachable.join(" or ")} just now, so those
          games are missing. Try again in a moment.
        </Alert>
      )}
      {failed.length > 0 && (
        <Alert
          severity="warning"
          sx={{ mt: 1, mb: 1 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => setEditing(true)}
            >
              Fix it
            </Button>
          }
        >
          Couldn&apos;t find {failed.join(" or ")}. Check the spelling.
        </Alert>
      )}
      {!!games?.length && (
        <BatchReview games={games} historyTick={historyTick} />
      )}
      {games && games.length === 0 && (
        <Typography fontSize="0.85rem" color="text.secondary" py={1}>
          No recent games found. Play a game and press Refresh.
        </Typography>
      )}

      <Stack>
        {games?.slice(0, shown).map((g) => {
          const r = myResult(g);
          const opp = g.mySide === "w" ? g.black : g.white;
          return (
            <ButtonBase
              key={`${g.source}-${g.id}`}
              onClick={() => {
                try {
                  onPick(getGameFromPgn(g.pgn), g.mySide === "w");
                } catch {
                  /* unreadable PGN */
                }
              }}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.25,
                px: 1,
                py: 0.9,
                borderRadius: "8px",
                textAlign: "left",
                justifyContent: "flex-start",
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <Box
                sx={{
                  width: 22,
                  height: 22,
                  borderRadius: "6px",
                  flexShrink: 0,
                  display: "grid",
                  placeItems: "center",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  color: "#fff",
                  bgcolor: r ? RESULT_STYLE[r].color : "action.disabled",
                }}
                aria-label={r ?? "unknown result"}
              >
                {r ? RESULT_STYLE[r].label : "?"}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontSize="0.88rem" noWrap>
                  vs {opp.name}
                  {opp.rating ? (
                    <Typography
                      component="span"
                      fontSize="0.8rem"
                      color="text.secondary"
                    >
                      {" "}
                      ({opp.rating})
                    </Typography>
                  ) : null}
                </Typography>
                <Typography fontSize="0.75rem" color="text.secondary" noWrap>
                  {[
                    g.source === "chesscom" ? "Chess.com" : "Lichess",
                    g.timeControl,
                    timeAgo(g.timestamp),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Typography>
              </Box>
              {reviewed.has(g.id) && (
                <Typography
                  fontSize="0.75rem"
                  color="text.secondary"
                  sx={{ display: "flex", alignItems: "center", gap: 0.4 }}
                >
                  <Icon icon="mdi:check" /> Reviewed
                </Typography>
              )}
              <Icon icon="mdi:chevron-right" />
            </ButtonBase>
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
