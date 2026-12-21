import { Box, Fab } from "@mui/material";
import { useState } from "react";
import EngineSettingsDialog from "./engineSettingsDialog";
import { Icon } from "@iconify/react";

export default function EngineSettingsButton() {
  const [openDialog, setOpenDialog] = useState(false);

  return (
    <>
      {/* On phones, room at the end of the page so the floating button
          doesn't cover the last lines. */}
      <Box
        aria-hidden
        sx={{ display: { xs: "block", md: "none" }, width: "100%", height: 56 }}
      />
      <Fab
        title="Engine settings"
        aria-label="Engine settings"
        color="secondary"
        size="small"
        sx={{
          top: "auto",
          right: 16,
          bottom: 16,
          left: "auto",
          position: "fixed",
        }}
        onClick={() => setOpenDialog(true)}
      >
        <Icon icon="mdi:settings" height={20} />
      </Fab>

      <EngineSettingsDialog
        open={openDialog}
        onClose={() => setOpenDialog(false)}
      />
    </>
  );
}
