import { useGameDatabase } from "@/hooks/useGameDatabase";
import { readGameInput } from "@/lib/gameInput";
import { GameOrigin } from "@/types/enums";
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid2 as Grid,
  Snackbar,
  Alert,
} from "@mui/material";
import { Chess } from "chess.js";
import { useRef, useState } from "react";
import GamePgnInput from "./gamePgnInput";
import ChessComInput from "./chessComInput";
import LichessInput from "./lichessInput";
import MyGames from "./myGames";
import { useSetAtom } from "jotai";
import { boardOrientationAtom } from "../analysis/states";

interface Props {
  open: boolean;
  onClose: () => void;
  setGame?: (game: Chess, whiteAtBottom?: boolean) => Promise<void>;
}

export default function NewGameDialog({ open, onClose, setGame }: Props) {
  const [pgn, setPgn] = useState("");
  // Only PGN for now. Chess.com / Lichess import (ChessComInput, LichessInput)
  // is kept in the code to bring back later.
  const gameOrigin = GameOrigin.Pgn as GameOrigin;
  const [parsingError, setParsingError] = useState("");
  const parsingErrorTimeout = useRef<NodeJS.Timeout | null>(null);
  const setBoardOrientation = useSetAtom(boardOrientationAtom);
  const { addGame } = useGameDatabase();

  const handleAddGame = async (pgn: string, boardOrientation?: boolean) => {
    const res = await readGameInput(pgn);
    if ("error" in res) {
      if (parsingErrorTimeout.current) {
        clearTimeout(parsingErrorTimeout.current);
      }
      setParsingError(res.error);
      parsingErrorTimeout.current = setTimeout(() => {
        setParsingError("");
      }, 6000);
      return;
    }
    try {
      if (setGame) {
        await setGame(res.game, boardOrientation ?? res.whiteAtBottom);
      } else {
        await addGame(res.game);
      }
      setBoardOrientation(boardOrientation ?? res.whiteAtBottom);
      handleClose();
    } catch (error) {
      console.error(error);
      setParsingError("Sorry, something went wrong opening that game.");
    }
  };

  const handleClose = () => {
    setPgn("");
    setParsingError("");
    if (parsingErrorTimeout.current) {
      clearTimeout(parsingErrorTimeout.current);
    }
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      slotProps={{
        paper: {
          sx: {
            position: "fixed",
            top: 0,
            width: "calc(100% - 10px)",
            marginY: { xs: "3vh", sm: 5 },
            maxHeight: { xs: "calc(100% - 5vh)", sm: "calc(100% - 64px)" },
          },
        },
      }}
    >
      <DialogTitle marginY={1} variant="h5">
        {setGame ? "Review another game" : "Add a game to your database"}
      </DialogTitle>
      <DialogContent sx={{ padding: { xs: 2, md: 3 } }}>
        <Grid
          container
          marginTop={1}
          alignItems="center"
          justifyContent="start"
          rowGap={2}
        >
          {setGame && (
            <MyGames
              onPick={async (g, whiteAtBottom) => {
                await setGame(g);
                setBoardOrientation(whiteAtBottom);
                handleClose();
              }}
            />
          )}

          {gameOrigin === GameOrigin.Pgn && (
            <GamePgnInput pgn={pgn} setPgn={setPgn} />
          )}

          {gameOrigin === GameOrigin.ChessCom && (
            <ChessComInput onSelect={handleAddGame} />
          )}

          {gameOrigin === GameOrigin.Lichess && (
            <LichessInput onSelect={handleAddGame} />
          )}

          <Snackbar open={!!parsingError}>
            <Alert
              onClose={() => setParsingError("")}
              severity="error"
              variant="filled"
              sx={{ width: "100%" }}
            >
              {parsingError}
            </Alert>
          </Snackbar>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ m: 2 }}>
        <Button variant="outlined" onClick={handleClose}>
          Cancel
        </Button>
        {gameOrigin === GameOrigin.Pgn && (
          <Button
            variant="contained"
            sx={{ marginLeft: 2 }}
            onClick={() => {
              handleAddGame(pgn);
            }}
          >
            {setGame ? "Review game" : "Add"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
