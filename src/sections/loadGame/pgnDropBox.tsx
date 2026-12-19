import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Icon } from "@iconify/react";
import { Chess } from "chess.js";
import { useState } from "react";
import { getGameFromPgn } from "@/lib/chess";

interface Props {
  onGame: (game: Chess) => Promise<void> | void;
}

// A PGN file can hold many games: keep only the first one.
const firstGame = (text: string): string => {
  const games = text.trim().split(/\n\s*\n(?=\[Event )/);
  return games[0] ?? "";
};

// The main way into the app: paste or upload a PGN and get the review.
export default function PgnDropBox({ onGame }: Props) {
  const [pgn, setPgn] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const submit = async (text: string) => {
    setError("");
    const cleaned = firstGame(text);
    if (!cleaned) {
      setError("Paste a PGN or upload a .pgn file first.");
      return;
    }
    let game: Chess;
    try {
      game = getGameFromPgn(cleaned);
    } catch {
      setError(
        "That doesn't look like a valid PGN. Copy it again from your chess site (usually Share → PGN) and try once more."
      );
      return;
    }
    if (!game.history().length) {
      setError("This PGN has no moves in it.");
      return;
    }
    await onGame(game);
  };

  const readFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = (e.target?.result as string) ?? "";
      setPgn(text);
      submit(text);
    };
    reader.readAsText(file);
  };

  return (
    <Box
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        readFile(e.dataTransfer.files?.[0]);
      }}
      sx={{
        width: "100%",
        maxWidth: 560,
        p: 2.5,
        borderRadius: 2,
        border: "2px dashed",
        borderColor: dragging ? "primary.main" : "divider",
        bgcolor: dragging ? "action.hover" : "transparent",
      }}
    >
      <Stack spacing={2}>
        <Box>
          <Typography variant="h6">Review your game</Typography>
          <Typography variant="body2" color="text.secondary">
            Paste your game&apos;s PGN below, or drop a .pgn file here.
            Stockfish checks every move in your browser.
          </Typography>
        </Box>

        <TextField
          label="Paste PGN here"
          multiline
          minRows={5}
          maxRows={10}
          value={pgn}
          onChange={(e) => setPgn(e.target.value)}
          placeholder={"1. e4 e5 2. Nf3 Nc6 3. Bb5 ..."}
        />

        {error && <Alert severity="error">{error}</Alert>}

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <Button
            variant="contained"
            size="large"
            sx={{ flex: 1 }}
            startIcon={<Icon icon="mdi:magnify-scan" />}
            onClick={() => submit(pgn)}
          >
            Review my game
          </Button>
          <Button
            variant="outlined"
            size="large"
            component="label"
            startIcon={<Icon icon="material-symbols:upload" />}
          >
            Upload .pgn file
            <input
              type="file"
              hidden
              accept=".pgn,.txt"
              onChange={(e) => {
                readFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
