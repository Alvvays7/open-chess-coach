// The games you saved, in this browser.
import { APP_NAME } from "@/branding";
import GameRow from "@/components/gameRow";
import { PageTitle } from "@/components/pageTitle";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { plural } from "@/lib/nextStep";
import {
  describeSaved,
  playersOf,
  Sort,
  SORTS,
  sortSaved,
} from "@/lib/savedGames";
import NewGameDialog from "@/sections/loadGame/loadGameDialog";
import CoachSays from "@/sections/playCoach/coachSays";
import { Game } from "@/types/game";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useMemo, useState } from "react";

const PAGE = 20;

export default function SavedGames() {
  const { games, deleteGame, gamesLoaded } = useGameDatabase(true);
  const [adding, setAdding] = useState(false);
  const [sort, setSort] = useState<Sort>("newest");
  const [shown, setShown] = useState(PAGE);
  const [menu, setMenu] = useState<{ game: Game; anchor: HTMLElement }>();
  const sorted = useMemo(() => sortSaved(games, sort), [games, sort]);

  const remove = async (game: Game) => {
    if (
      window.confirm(
        `Delete ${playersOf(game)} and its review from your saved games? This cannot be undone.`
      )
    )
      await deleteGame(game.id);
  };

  const pick = (action: (game: Game) => unknown) => () => {
    setMenu(undefined);
    if (menu) void action(menu.game);
  };

  const addButton = (
    <Button variant="outlined" color="inherit" onClick={() => setAdding(true)}>
      Add a game
    </Button>
  );

  return (
    <Stack spacing={2} sx={{ maxWidth: 760, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle title={`${APP_NAME} · Saved games`} heading="Saved games" />

      {gamesLoaded && !games.length && (
        <CoachSays
          talk={{
            mood: "happy",
            text: "No saved games yet. Want to keep one? Open it, then press More and Save game.",
            note: "Saved games stay in this browser only.",
          }}
        >
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button component={NextLink} href="/" variant="contained">
              Review a game
            </Button>
            {addButton}
          </Stack>
        </CoachSays>
      )}

      {!!games.length && (
        <>
          <Stack
            direction="row"
            flexWrap="wrap"
            alignItems="center"
            justifyContent="space-between"
            gap={1.5}
          >
            <Typography fontSize="0.9rem" color="text.secondary">
              {plural(games.length, "saved game")}, kept in this browser only
            </Typography>
            <Stack direction="row" gap={1}>
              {games.length > 1 && (
                <TextField
                  select
                  size="small"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  slotProps={{
                    select: { native: true },
                    htmlInput: { "aria-label": "Sort games" },
                  }}
                  sx={{ "& select": { fontSize: "0.875rem", py: 0.9 } }}
                >
                  {Object.entries(SORTS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </TextField>
              )}
              {addButton}
            </Stack>
          </Stack>

          <Paper variant="outlined" sx={{ p: 1, borderRadius: "14px" }}>
            <Stack
              component="ul"
              aria-label="Saved games"
              sx={{ m: 0, p: 0, listStyle: "none" }}
            >
              {sorted.slice(0, shown).map((g) => (
                <Stack
                  key={g.id}
                  component="li"
                  direction="row"
                  alignItems="center"
                >
                  <GameRow
                    {...describeSaved(g)}
                    reviewed={!!g.eval}
                    href={`/?gameId=${g.id}`}
                  />
                  <IconButton
                    aria-label={`More for ${playersOf(g)}`}
                    aria-haspopup="menu"
                    onClick={(e) =>
                      setMenu({ game: g, anchor: e.currentTarget })
                    }
                    sx={{ color: "text.secondary" }}
                  >
                    <Icon icon="mdi:dots-horizontal" height={20} />
                  </IconButton>
                </Stack>
              ))}
            </Stack>
            {games.length > shown && (
              <Box textAlign="center">
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => setShown((s) => s + PAGE)}
                  sx={{ color: "text.secondary" }}
                >
                  Show more
                </Button>
              </Box>
            )}
          </Paper>
        </>
      )}

      <Menu
        anchorEl={menu?.anchor}
        open={!!menu}
        onClose={() => setMenu(undefined)}
      >
        <MenuItem
          onClick={pick((g) => navigator.clipboard?.writeText?.(g.pgn))}
        >
          Copy PGN
        </MenuItem>
        <MenuItem onClick={pick(remove)}>Delete</MenuItem>
      </Menu>

      <NewGameDialog open={adding} onClose={() => setAdding(false)} />
    </Stack>
  );
}
