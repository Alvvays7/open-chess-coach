// The first step on an empty Coach, Practice, Openings or Roadmap page, done
// right there: add your username, then review your recent games in one go.
// No trip back to the Review page.
import { HISTORY_EVENT } from "@/lib/coachHistory";
import {
  ACCOUNTS_EVENT,
  fetchMyGames,
  hasAccounts,
  loadAccounts,
  MyAccounts,
  MyGamesError,
} from "@/lib/myAccounts";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import BatchReview, { pendingGames } from "./batchReview";
import { ConnectForm } from "./myGames";

interface Props {
  // The user started something here (saved a username or a review), so the
  // page keeps this box even once it has data: a review in progress goes on.
  onStart?: () => void;
}

export default function StartHere({ onStart }: Props) {
  const [accounts, setAccounts] = useState<MyAccounts>({});
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  // A review ran here: its own "Done" message says what happened.
  const [ran, setRan] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setAccounts(loadAccounts());
      setLoaded(true);
    };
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
  // Same query as the Review page's list, so it's shared and cached.
  const query = useQuery({
    queryKey: ["my-games", accounts],
    queryFn: () => fetchMyGames(accounts),
    enabled: connected,
    staleTime: 2 * 60 * 1000,
    retry: (n, e) =>
      !(e instanceof MyGamesError && e.kind === "not-found") && n < 1,
  });
  const games = query.data?.games;
  const failed = query.data?.failed ?? [];

  const card = {
    width: "100%",
    p: 2,
    borderRadius: "14px",
    border: 1,
    borderColor: "divider",
    bgcolor: "background.paper",
  };

  // Nothing until localStorage is read, so a connected user never sees the
  // form flash.
  if (!loaded) return null;

  if (!connected || editing) {
    return (
      <Box sx={card} id="start-here">
        <Typography fontWeight={600} fontSize="0.95rem" mb={1.25}>
          {editing ? "Change your usernames" : "Add your username"}
        </Typography>
        <ConnectForm
          bare
          initial={accounts}
          submitLabel="Find my games"
          onDone={() => {
            setEditing(false);
            onStart?.();
          }}
          onCancel={editing ? () => setEditing(false) : undefined}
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

  // Worked out on every render; a saved game re-renders through historyTick.
  const pending = games ? pendingGames(games) : [];

  return (
    <Box sx={card} id="start-here">
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        gap={1}
        mb={1}
      >
        <Typography fontSize="0.8rem" color="text.secondary" noWrap>
          {names}
        </Typography>
        <Button
          size="small"
          color="inherit"
          onClick={() => setEditing(true)}
          sx={{ color: "text.secondary", flexShrink: 0 }}
        >
          Change
        </Button>
      </Stack>

      {query.isLoading && (
        <Stack direction="row" alignItems="center" gap={1} py={1}>
          <CircularProgress size={16} />
          <Typography fontSize="0.85rem" color="text.secondary">
            Loading your recent games…
          </Typography>
        </Stack>
      )}

      {query.isError && !games && (
        <Alert
          severity="warning"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() =>
                query.error instanceof MyGamesError &&
                query.error.kind === "not-found"
                  ? setEditing(true)
                  : query.refetch()
              }
            >
              {query.error instanceof MyGamesError &&
              query.error.kind === "not-found"
                ? "Fix it"
                : "Try again"}
            </Button>
          }
        >
          {(query.error as Error).message}
        </Alert>
      )}

      {failed.length > 0 && (
        <Alert
          severity="warning"
          sx={{ mb: 1 }}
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

      {games && games.length === 0 && (
        <Typography fontSize="0.85rem" color="text.secondary">
          No recent games found. Play a game, then come back here.
        </Typography>
      )}

      {!!games?.length && (
        <>
          <BatchReview
            games={games}
            historyTick={historyTick}
            onStart={() => {
              setRan(true);
              onStart?.();
            }}
          />
          {pending.length === 0 && !ran && (
            <Typography fontSize="0.85rem" color="text.secondary">
              Your recent games are already reviewed. Pick any of them on the{" "}
              <Link component={NextLink} href="/" color="inherit">
                Review page
              </Link>{" "}
              to go through it move by move.
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}
