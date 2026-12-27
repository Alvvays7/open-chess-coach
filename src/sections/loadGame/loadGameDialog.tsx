// Pick another game to review or, on the Saved page, add one to the list.
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { Icon } from "@iconify/react";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { Chess } from "chess.js";
import PgnDropBox from "./pgnDropBox";
import PickGame, { PgnHelp } from "./pickGame";

interface Props {
  open: boolean;
  onClose: () => void;
  // Without it, the game is saved.
  setGame?: (game: Chess, whiteAtBottom?: boolean) => Promise<void>;
}

export default function NewGameDialog({ open, onClose, setGame }: Props) {
  const { addGame } = useGameDatabase();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      // Starts at the top and stays put when its contents change.
      sx={{ "& .MuiDialog-container": { alignItems: "flex-start" } }}
      slotProps={{ paper: { sx: { mx: { xs: 1, sm: 4 }, width: "100%" } } }}
    >
      <DialogTitle sx={{ pr: 7 }}>
        {setGame ? "Review another game" : "Add a game"}
        <IconButton
          aria-label="Close"
          onClick={onClose}
          sx={{ position: "absolute", right: 12, top: 12 }}
        >
          <Icon icon="mdi:close" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ px: { xs: 2, sm: 3 } }}>
        {setGame ? (
          <PickGame
            flat
            onGame={async (game, whiteAtBottom) => {
              await setGame(game, whiteAtBottom);
              onClose();
            }}
          />
        ) : (
          <>
            <PgnDropBox
              hideHeader
              flat
              submitLabel="Save this game"
              onGame={async (game) => {
                await addGame(game);
                onClose();
              }}
            />
            <PgnHelp />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
