// Your Chess.com and Lichess usernames.
import { MyAccounts, saveAccounts } from "@/lib/myAccounts";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";

export default function ConnectForm({
  initial,
  onDone,
  onCancel,
  bare,
  submitLabel = "Show my games",
}: {
  initial: MyAccounts;
  onDone: () => void;
  onCancel?: () => void;
  bare?: boolean; // no heading: the page around it already explains
  submitLabel?: string;
}) {
  const [chesscom, setChesscom] = useState(initial.chesscom ?? "");
  const [lichess, setLichess] = useState(initial.lichess ?? "");
  const canSave = !!(chesscom.trim() || lichess.trim());

  return (
    <Box
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave) return;
        saveAccounts({ chesscom, lichess });
        onDone();
      }}
    >
      {!bare && (
        <>
          <Typography fontWeight={600} fontSize="0.95rem">
            Review your own games in one click
          </Typography>
          <Typography fontSize="0.875rem" color="text.secondary" mb={1.5}>
            Add your username and your recent games show up here. They also
            count on your coach and roadmap automatically.
          </Typography>
        </>
      )}
      {/* Wraps instead of squeezing: the button drops to its own line. */}
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <TextField
          size="small"
          label="Chess.com username"
          value={chesscom}
          onChange={(e) => setChesscom(e.target.value)}
          autoComplete="off"
          sx={{ flex: "1 1 200px" }}
        />
        <TextField
          size="small"
          label="Lichess username"
          value={lichess}
          onChange={(e) => setLichess(e.target.value)}
          autoComplete="off"
          sx={{ flex: "1 1 200px" }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={!canSave}
          sx={{ flex: "1 0 auto" }}
        >
          {submitLabel}
        </Button>
      </Stack>
      {onCancel && (
        <Button size="small" color="inherit" onClick={onCancel} sx={{ mt: 1 }}>
          Cancel
        </Button>
      )}
    </Box>
  );
}
