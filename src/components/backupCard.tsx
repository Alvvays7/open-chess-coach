// Download a backup of everything, or bring one back. Used on the Coach and
// Privacy pages.
import {
  BackupSummary,
  downloadBackup,
  lastBackupAt,
  parseBackup,
  restoreBackup,
  RestoreError,
  hasProgress,
  summarize,
  Backup,
} from "@/lib/backup";
import { friendlyDay } from "@/lib/gameDate";
import { Icon } from "@iconify/react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// restoreOnlyIfEmpty: with nothing here yet worth backing up, offer only to
// bring a backup back (someone moving from another device). `refresh` is
// anything that changes when the data might have, such as a game count.
export default function BackupCard({
  restoreOnlyIfEmpty,
  refresh,
}: {
  restoreOnlyIfEmpty?: boolean;
  refresh?: unknown;
}) {
  // undefined while checking, so the card doesn't change shape on load
  const [restoreOnly, setRestoreOnly] = useState<boolean | undefined>(
    restoreOnlyIfEmpty ? undefined : false
  );
  useEffect(() => {
    if (!restoreOnlyIfEmpty) return;
    let live = true;
    hasProgress().then((p) => live && setRestoreOnly(!p));
    return () => {
      live = false;
    };
  }, [restoreOnlyIfEmpty, refresh]);
  const [last, setLast] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<{
    backup: Backup;
    summary: BackupSummary;
  }>();
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => setLast(lastBackupAt()), []);

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    if (!file) return;
    const parsed = parseBackup(await file.text());
    if ("error" in parsed) setError(parsed.error);
    else
      setPending({ backup: parsed.backup, summary: summarize(parsed.backup) });
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending.backup);
      // Start fresh so every page reads the restored data.
      window.location.reload();
    } catch (e) {
      setBusy(false);
      setPending(undefined);
      setError(
        e instanceof RestoreError
          ? e.message
          : "Something went wrong during the restore. Your backup file is fine: reload the page and check your data before trying again."
      );
    }
  };

  if (restoreOnly === undefined) return null;

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: "14px" }}>
      <Stack direction="row" spacing={1} alignItems="center" mb={0.5}>
        <Icon icon="mdi:content-save-outline" height={20} />
        <Typography variant="subtitle1" component="h2">
          {restoreOnly
            ? "Used the app on another device?"
            : "Back up your progress"}
        </Typography>
      </Stack>
      <Typography color="text.secondary" fontSize="0.875rem" mb={1.5}>
        {restoreOnly
          ? "Bring your games, stats and Roadmap progress here from a backup file."
          : "Your games, stats, Roadmap progress and settings live only in this browser. Download a backup file to keep them safe, or to move them to another device or browser. Your AI key is never put in the file."}
      </Typography>
      <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
        {!restoreOnly && (
          <Button
            variant="contained"
            size="small"
            onClick={async () => {
              await downloadBackup();
              setLast(lastBackupAt());
            }}
          >
            Download my backup
          </Button>
        )}
        <Button
          variant="outlined"
          size="small"
          onClick={() => fileInput.current?.click()}
        >
          Restore from backup
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="backup-file"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = ""; // the same file can be picked again
          }}
        />
        {!restoreOnly && (
          <Typography color="text.secondary" fontSize="0.8rem">
            {last ? `Last backup: ${friendlyDay(last)}` : "No backup yet"}
          </Typography>
        )}
      </Stack>
      {error && (
        <Alert
          severity="error"
          sx={{ mt: 1.5 }}
          onClose={() => setError(undefined)}
        >
          {error}
        </Alert>
      )}

      <Dialog open={!!pending} onClose={() => !busy && setPending(undefined)}>
        <DialogTitle>Restore this backup?</DialogTitle>
        <DialogContent>
          {pending && (
            <Box>
              <Typography mb={1.5}>
                Backup from{" "}
                {friendlyDay(Date.parse(pending.summary.exportedAt))}:{" "}
                {plural(pending.summary.reviewedGames, "reviewed game")} and{" "}
                {plural(pending.summary.savedGames, "saved game")}, with your
                progress and settings.
              </Typography>
              <Typography color="text.secondary" fontSize="0.875rem">
                It replaces everything the app has in this browser now. Anything
                you did here since that backup will be lost.
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setPending(undefined)}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy} onClick={restore}>
            {busy ? "Restoring…" : "Restore"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
