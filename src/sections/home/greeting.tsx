// The top of the home page for someone who has been here before: hello, and one
// button for the most useful next thing. It's there at once, from what's
// saved; your newest games change it in place when they arrive.
import CoachAvatar from "@/components/coachAvatar";
import { useMyGames } from "@/hooks/useMyGames";
import { getGameFromPgn } from "@/lib/chess";
import { loadHistory, loadLiveMistakes } from "@/lib/coachHistory";
import {
  hello,
  loadRecentGames,
  Next,
  nextThing,
  saveRecentGames,
} from "@/lib/greeting";
import { hasAccounts, loadAccounts } from "@/lib/myAccounts";
import { duePuzzles, loadPuzzles } from "@/lib/practice";
import { pendingGames } from "@/sections/loadGame/batchReview";
import { peekAtMatch } from "@/sections/playCoach/states";
import { Box, Button, Stack, Typography } from "@mui/material";
import { Chess } from "chess.js";
import NextLink from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

const unfinishedGame = () => {
  const saved = peekAtMatch();
  if (!saved || saved.match.over || !saved.game.history().length) return;
  return { yourTurn: saved.game.turn() === saved.match.you };
};

export const hasBeenHere = (): boolean =>
  hasAccounts(loadAccounts()) ||
  !!loadHistory().length ||
  !!loadLiveMistakes().length ||
  !!unfinishedGame();

export default function Greeting({
  onGame,
}: {
  onGame: (game: Chess, whiteAtBottom: boolean) => unknown;
}) {
  const { accounts: mine, loaded, games, historyTick } = useMyGames();
  const [first] = useState(loadAccounts);
  const accounts = loaded ? mine : first;

  useEffect(() => {
    if (games) saveRecentGames(accounts, games);
  }, [games, accounts]);

  const latest = useMemo(
    () =>
      nextThing({
        pending: pendingGames(games ?? loadRecentGames(accounts)).reverse(),
        coachGame: unfinishedGame(),
        puzzles: duePuzzles(loadPuzzles()).length,
      }),
    // A game that was just reviewed goes up in historyTick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [games, accounts, historyTick]
  );

  // The button never changes while you're about to press it.
  const [busy, setBusy] = useState(false);
  const shown = useRef<Next>(latest);
  if (!busy) shown.current = latest;
  const next = shown.current;

  return (
    <Stack
      sx={{
        width: "100%",
        mb: { xs: 4, md: 5 },
        alignItems: { xs: "center", md: "flex-start" },
      }}
    >
      <CoachAvatar mood="happy" size={72} />
      <Typography
        component="h1"
        sx={{
          mt: 2,
          fontSize: { xs: "2rem", md: "2.5rem" },
          fontWeight: 650,
          letterSpacing: "-0.035em",
          lineHeight: 1.1,
          textWrap: "balance",
          overflowWrap: "anywhere",
        }}
      >
        {hello(accounts.chesscom || accounts.lichess)}
      </Typography>
      {/* Room for the longest line, so nothing below moves when it changes. */}
      <Typography
        color="text.secondary"
        sx={{
          mt: 1.5,
          mb: 2.5,
          minHeight: { xs: "3.1em", lg: "1.55em" },
          fontSize: { xs: "1.05rem", md: "1.1rem" },
          lineHeight: 1.55,
          maxWidth: { xs: 460, lg: "none" },
          textWrap: "balance",
          overflowWrap: "anywhere",
        }}
      >
        {next.text}
      </Typography>
      <Box
        sx={{ width: { xs: "100%", sm: "auto" } }}
        onPointerEnter={() => setBusy(true)}
        onPointerLeave={() => setBusy(false)}
        onFocus={() => setBusy(true)}
        onBlur={() => setBusy(false)}
      >
        <Button
          variant="contained"
          size="large"
          fullWidth
          sx={{ px: 4 }}
          {...(next.kind === "review"
            ? {
                onClick: () =>
                  onGame(
                    getGameFromPgn(next.game.pgn),
                    next.game.mySide === "w"
                  ),
              }
            : { component: NextLink, href: next.href })}
        >
          {next.button}
        </Button>
      </Box>
    </Stack>
  );
}
