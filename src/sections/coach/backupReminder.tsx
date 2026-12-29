import {
  downloadBackup,
  shouldRemindBackup,
  snoozeBackupReminder,
} from "@/lib/backup";
import { clearsUnusedData } from "@/lib/browserLimits";
import { Box, Button, Typography } from "@mui/material";
import { useEffect, useState } from "react";

export default function BackupReminder({ games }: { games: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(shouldRemindBackup(games)), [games]);
  if (!show) return null;

  return (
    <Box textAlign="center">
      <Typography fontSize="0.875rem" color="text.secondary">
        Your {games} reviewed games and your progress are saved only in this
        browser.{" "}
        {clearsUnusedData()
          ? "It deletes a site's saved data if you don't open the site for about a week, so a backup keeps them safe."
          : "A backup keeps them safe."}
      </Typography>
      <Button
        color="inherit"
        size="small"
        onClick={async () => {
          await downloadBackup();
          setShow(false);
        }}
      >
        Download backup
      </Button>
      <Button
        color="inherit"
        size="small"
        sx={{ color: "text.secondary" }}
        onClick={() => {
          snoozeBackupReminder();
          setShow(false);
        }}
      >
        Not now
      </Button>
    </Box>
  );
}
