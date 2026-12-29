// The first step on an empty Coach, Practice, Openings or Roadmap page, done
// right there: add your username, then review your recent games in one go.
// No trip back to the Review page.
import { useMyGames } from "@/hooks/useMyGames";
import { CARD } from "@/theme";
import {
  Box,
  Button,
  CircularProgress,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useState } from "react";
import BatchReview, { pendingGames } from "./batchReview";
import ConnectForm from "./connectForm";
import MyGamesProblems from "./myGamesProblems";

interface Props {
  // The user started something here (saved a username or a review), so the
  // page keeps this box even once it has data: a review in progress goes on.
  onStart?: () => void;
}

export default function StartHere({ onStart }: Props) {
  const my = useMyGames();
  const { accounts, loaded, connected, names, games, historyTick } = my;
  const [editing, setEditing] = useState(false);
  // A review ran here: its own "Done" message says what happened.
  const [ran, setRan] = useState(false);

  // Nothing until localStorage is read, so a connected user never sees the
  // form flash.
  if (!loaded) return null;

  if (!connected || editing) {
    return (
      <Box sx={CARD} id="start-here">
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

  // Worked out on every render; a saved game re-renders through historyTick.
  const pending = games ? pendingGames(games) : [];

  return (
    <Box sx={CARD} id="start-here">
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

      {my.loading && (
        <Stack direction="row" alignItems="center" gap={1} py={1}>
          <CircularProgress size={16} />
          <Typography fontSize="0.875rem" color="text.secondary">
            Loading your recent games…
          </Typography>
        </Stack>
      )}

      <MyGamesProblems my={my} onFix={() => setEditing(true)} />

      {games && games.length === 0 && (
        <Typography fontSize="0.875rem" color="text.secondary">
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
            <Typography fontSize="0.875rem" color="text.secondary">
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
