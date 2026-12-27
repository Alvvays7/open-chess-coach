import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { CARD } from "@/theme";
import { Icon } from "@iconify/react";
import { Chess } from "chess.js";
import { useState } from "react";
import {
  describeGame,
  firstGame,
  parseLink,
  readGameInput,
  splitGames,
} from "@/lib/gameInput";

interface Props {
  onGame: (game: Chess, whiteAtBottom?: boolean) => Promise<unknown> | unknown;
  hideHeader?: boolean;
  flat?: boolean; // no card around it: it's already inside a window
  submitLabel?: string;
}

// The main way into the app: paste or upload a PGN and get the review.
export default function PgnDropBox({
  onGame,
  hideHeader,
  flat,
  submitLabel = "Review my game",
}: Props) {
  const [pgn, setPgn] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fetching, setFetching] = useState(false);
  // A file with several games: let the player pick which one.
  const [choices, setChoices] = useState<string[]>([]);

  const submit = async (text: string, picked = false) => {
    setError("");
    const games = splitGames(text);
    if (!picked && games.length > 1) {
      setChoices(games);
      return;
    }
    setChoices([]);
    const link = parseLink(firstGame(text));
    setFetching(link?.site === "lichess");
    const res = await readGameInput(text);
    setFetching(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    try {
      await onGame(res.game, res.whiteAtBottom);
    } catch (e) {
      console.error(e);
      setError("Sorry, something went wrong with that game. Try again.");
    }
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
        ...(flat
          ? { width: "100%" }
          : { ...CARD, maxWidth: 600, p: { xs: 2, sm: 2.5 } }),
        outline: dragging ? "2px dashed" : "none",
        outlineOffset: 4,
        borderRadius: "14px",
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
          multiline
          minRows={6}
          maxRows={10}
          value={pgn}
          onChange={(e) => setPgn(e.target.value)}
          placeholder={
            "Paste your PGN or a Lichess game link here…\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 …"
          }
          slotProps={{
            htmlInput: { "aria-label": "Paste a PGN or a Lichess game link" },
            input: {
              sx: {
                fontSize: "0.9rem",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              },
            },
          }}
        />

        {error && <Alert severity="error">{error}</Alert>}

        {choices.length > 1 && (
          <Box>
            <Typography fontSize="0.9rem" sx={{ mb: 1 }}>
              This file has {choices.length} games. Pick one:
            </Typography>
            <Stack
              spacing={0.5}
              sx={{
                maxHeight: 260,
                overflowY: "auto",
                border: 1,
                borderColor: "divider",
                borderRadius: "10px",
                p: 0.5,
              }}
            >
              {choices.map((g, i) => (
                <Button
                  key={i}
                  color="inherit"
                  onClick={() => submit(g, true)}
                  sx={{
                    justifyContent: "flex-start",
                    textTransform: "none",
                    textAlign: "left",
                  }}
                >
                  {describeGame(g, i + 1)}
                </Button>
              ))}
            </Stack>
          </Box>
        )}

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <Button
            variant="contained"
            size="large"
            sx={{ flex: 1 }}
            onClick={() => submit(pgn)}
            disabled={fetching}
          >
            {fetching ? "Getting the game from Lichess…" : submitLabel}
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
