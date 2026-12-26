import { useAtomValue } from "jotai";
import { gameAtom, isGameInProgressAtom, playerColorAtom } from "./states";
import { Button, Grid2 as Grid, Typography } from "@mui/material";
import { resultLabel, useOpenReview } from "./gameResult";

export default function GameRecap() {
  const game = useAtomValue(gameAtom);
  const playerColor = useAtomValue(playerColorAtom);
  const isGameInProgress = useAtomValue(isGameInProgressAtom);
  const openReview = useOpenReview();

  if (isGameInProgress || !game.history().length) return null;

  return (
    <Grid
      container
      justifyContent="center"
      alignItems="center"
      gap={2}
      size={12}
    >
      <Grid container justifyContent="center" size={12}>
        <Typography>{resultLabel(game, playerColor, "Stockfish")}</Typography>
      </Grid>

      <Button variant="outlined" onClick={() => openReview(game, playerColor)}>
        Open game analysis
      </Button>
    </Grid>
  );
}
