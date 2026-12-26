import { Box, Button, Typography } from "@mui/material";
import { useState } from "react";
import GameSettingsDialog from "./gameSettingsDialog";
import { gameAtom } from "../states";
import { useAtomValue } from "jotai";

export default function GameSettingsButton() {
  const [openDialog, setOpenDialog] = useState(false);
  const game = useAtomValue(gameAtom);

  return (
    <>
      {!game.history().length && (
        <Box textAlign="center">
          <Typography variant="h6">Play against Stockfish</Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Pick a strength and a side. When the game is over, review it with
            your coach.
          </Typography>
        </Box>
      )}
      <Button variant="contained" onClick={() => setOpenDialog(true)}>
        {game.history().length ? "Start new game" : "Start game"}
      </Button>

      <GameSettingsDialog
        open={openDialog}
        onClose={() => setOpenDialog(false)}
      />
    </>
  );
}
