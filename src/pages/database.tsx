import { APP_NAME } from "@/branding";
import { Grid2 as Grid, Typography } from "@mui/material";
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
import { PageTitle } from "@/components/pageTitle";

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
  const { games, deleteGame } = useGameDatabase(true);
  const router = useRouter();

  const handleDeleteGameRow = useCallback(
    (id: GridRowId) => async () => {
      if (typeof id !== "number") {
        throw new Error("Unable to remove game");
      }
      await deleteGame(id);
    },
    [deleteGame]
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
        minWidth: 180,
        valueGetter: (_, row) =>
          `${playerLabel(row.white, "White")} vs ${playerLabel(row.black, "Black")}`,
      },
      {
        field: "result",
        headerName: "Result",
        headerAlign: "center",
        align: "center",
        width: 80,
        valueGetter: (_, row) =>
          row.result && row.result !== "*" ? row.result : "",
      },
      {
        field: "date",
        headerName: "Date",
        width: 110,
        valueGetter: (_, row) =>
          row.date && !row.date.includes("?") ? row.date : "",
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
        width: 130,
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
      <PageTitle title={`${APP_NAME} · Saved games`} />

      <Grid container justifyContent="center" alignItems="center" size={12}>
        <LoadGameButton />
      </Grid>

      <Grid container justifyContent="center" alignItems="center" size={12}>
        <Typography variant="subtitle2" textAlign="center" px={2}>
          {games.length
            ? `You have ${games.length} saved game${games.length !== 1 ? "s" : ""}. They're kept in this browser only.`
            : "No saved games yet. Press the save button under a game's review to keep it here."}
        </Typography>
      </Grid>

      <Grid size={12} maxWidth={760} px={2}>
        <DataGrid
          aria-label="Games list"
          rows={games}
          columns={columns}
          disableColumnMenu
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
    </Grid>
  );
}
