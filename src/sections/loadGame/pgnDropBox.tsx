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
  hideHeader?: boolean;
}

// A PGN file can hold many games: keep only the first one.
const firstGame = (text: string): string => {
  const games = text.trim().split(/\n\s*\n(?=\[Event )/);
  return games[0] ?? "";
};

// The main way into the app: paste or upload a PGN and get the review.
export default function PgnDropBox({ onGame, hideHeader }: Props) {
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
        maxWidth: 600,
        p: { xs: 2, sm: 2.5 },
        borderRadius: "14px",
        border: "1px solid",
        borderColor: dragging ? "text.primary" : "divider",
        borderStyle: dragging ? "dashed" : "solid",
        bgcolor: "background.paper",
        boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.04)",
        transition: "border-color .15s",
      }}
    >
      <Stack spacing={2}>
        {!hideHeader && (
          <Box>
            <Typography variant="h6">Review your game</Typography>
            <Typography variant="body2" color="text.secondary">
              Paste your game&apos;s PGN below, or drop a .pgn file here.
              Stockfish checks every move in your browser.
            </Typography>
          </Box>
        )}

        <TextField
          aria-label="Paste PGN here"
          multiline
          minRows={6}
          maxRows={10}
          value={pgn}
          onChange={(e) => setPgn(e.target.value)}
          placeholder={
            "Paste your PGN here…\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 …"
          }
          slotProps={{
            input: {
              sx: {
                fontSize: "0.9rem",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              },
            },
          }}
        />

        {error && <Alert severity="error">{error}</Alert>}

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <Button
            variant="contained"
            size="large"
            sx={{ flex: 1 }}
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
            Upload file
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
