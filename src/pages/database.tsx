import { APP_NAME } from "@/branding";
import {
  Button,
  Grid2 as Grid,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { Icon } from "@iconify/react";
import {
  DataGrid,
  GridColDef,
  GridLocaleText,
  GRID_DEFAULT_LOCALE_TEXT,
  GridActionsCellItem,
  GridRowId,
} from "@mui/x-data-grid";
import { useCallback, useMemo } from "react";
import { blue, red } from "@mui/material/colors";
import LoadGameButton from "@/sections/loadGame/loadGameButton";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useRouter } from "next/router";
import NextLink from "next/link";
import { PageTitle } from "@/components/pageTitle";
import { friendlyDateOf, gameDayOf } from "@/lib/gameDate";

const playerLabel = (
  p: { name?: string; rating?: number } | undefined,
  fallback: string
) => {
  const name = p?.name && p.name !== "?" ? p.name : fallback;
  return p?.rating ? `${name} (${p.rating})` : name;
};

const gridLocaleText: GridLocaleText = {
  ...GRID_DEFAULT_LOCALE_TEXT,
  noRowsLabel: "No games found",
};

export default function GameDatabase() {
  const { games, deleteGame, gamesLoaded } = useGameDatabase(true);
  const router = useRouter();
  // On a phone, keep the players, result and buttons; drop date and status.
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("sm"));

  const handleDeleteGameRow = useCallback(
    (id: GridRowId) => async () => {
      if (typeof id !== "number") {
        throw new Error("Unable to remove game");
      }
      const g = games.find((x) => x.id === id);
      const name = g ? `${g.white.name} vs ${g.black.name}` : "this game";
      if (
        !window.confirm(
          `Delete ${name} and its review from your saved games? This cannot be undone.`
        )
      )
        return;
      await deleteGame(id);
    },
    [deleteGame, games]
  );

  const handleCopyGameRow = useCallback(
    (id: GridRowId) => async () => {
      if (typeof id !== "number") {
        throw new Error("Unable to copy game");
      }
      const game = games.find((g) => g.id === id);
      if (game) await navigator.clipboard?.writeText?.(game.pgn);
    },
    [games]
  );

  const columns: GridColDef[] = useMemo(
    () => [
      {
        field: "players",
        headerName: "Players",
        flex: 2,
        minWidth: 120,
        valueGetter: (_, row) =>
          `${playerLabel(row.white, "White")} vs ${playerLabel(row.black, "Black")}`,
      },
      {
        field: "result",
        headerName: "Result",
        headerAlign: "center",
        align: "center",
        width: 84,
        sortable: false,
        valueGetter: (_, row) =>
          row.result && row.result !== "*" ? row.result : "",
      },
      {
        field: "date",
        headerName: "Date",
        width: 110,
        // Sorted by the day itself, shown like everywhere else
        valueGetter: (_, row) => gameDayOf(row.pgn, row.date)?.getTime() ?? 0,
        valueFormatter: (_, row) => friendlyDateOf(row.pgn, row.date) ?? "",
      },
      {
        field: "eval",
        headerName: "Reviewed",
        type: "boolean",
        headerAlign: "center",
        align: "center",
        width: 90,
        valueGetter: (_, row) => !!row.eval,
      },
      {
        field: "actions",
        type: "actions",
        headerName: "",
        width: 120,
        getActions: ({ id }) => [
          <GridActionsCellItem
            icon={<Icon icon="mdi:magnify" width="20px" />}
            label="Open the review"
            onClick={() =>
              router.push({ pathname: "/", query: { gameId: id } })
            }
            color="inherit"
            key={`${id}-open`}
          />,
          <GridActionsCellItem
            icon={
              <Icon icon="ri:clipboard-line" color={blue[400]} width="20px" />
            }
            label="Copy PGN"
            onClick={handleCopyGameRow(id)}
            color="inherit"
            key={`${id}-copy`}
          />,
          <GridActionsCellItem
            icon={
              <Icon icon="mdi:delete-outline" color={red[400]} width="20px" />
            }
            label="Delete"
            onClick={handleDeleteGameRow(id)}
            color="inherit"
            key={`${id}-delete`}
          />,
        ],
      },
    ],
    [handleDeleteGameRow, handleCopyGameRow, router]
  );

  return (
    <Grid
      container
      justifyContent="center"
      alignItems="center"
      gap={4}
      marginTop={6}
    >
      <PageTitle title={`${APP_NAME} · Saved games`} heading="Saved games" />

      {gamesLoaded && !games.length && (
        <Stack
          alignItems="center"
          textAlign="center"
          spacing={1}
          sx={{
            mx: 2,
            p: 3,
            maxWidth: 520,
            width: "100%",
            border: 1,
            borderColor: "divider",
            borderRadius: "14px",
            bgcolor: "background.paper",
          }}
        >
          <Icon icon="mdi:folder-outline" height={28} />
          <Typography fontWeight={600}>No saved games yet</Typography>
          <Typography variant="body2" color="text.secondary">
            When you review a game, press the save button under the board to
            keep it here. Saved games stay in this browser only.
          </Typography>
          <Stack
            direction="row"
            gap={1}
            pt={1}
            flexWrap="wrap"
            justifyContent="center"
          >
            <Button
              component={NextLink}
              href="/"
              variant="contained"
              size="small"
            >
              Review a game
            </Button>
            <LoadGameButton label="Add a game" size="small" />
          </Stack>
        </Stack>
      )}

      {!!games.length && (
        <>
          <Grid container justifyContent="center" alignItems="center" size={12}>
            <LoadGameButton />
          </Grid>
          <Grid container justifyContent="center" alignItems="center" size={12}>
            <Typography variant="subtitle2" textAlign="center" px={2}>
              {`You have ${games.length} saved game${games.length !== 1 ? "s" : ""}. They're kept in this browser only.`}
            </Typography>
          </Grid>
        </>
      )}

      {/* No table until there are games: an empty one has no height. */}
      {!!games.length && (
        <Grid size={12} maxWidth={760} px={2}>
          <DataGrid
            aria-label="Games list"
            rows={games}
            columns={columns}
            disableColumnMenu
            columnVisibilityModel={{ date: !narrow, eval: !narrow }}
            hideFooter={true}
            localeText={gridLocaleText}
            initialState={{
              sorting: {
                sortModel: [
                  {
                    field: "date",
                    sort: "desc",
                  },
                ],
              },
            }}
          />
        </Grid>
      )}
    </Grid>
  );
}
