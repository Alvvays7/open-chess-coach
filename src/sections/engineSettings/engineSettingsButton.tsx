import { Fab } from "@mui/material";
import { useState } from "react";
import EngineSettingsDialog from "./engineSettingsDialog";
import { Icon } from "@iconify/react";
import { ToolbarButton } from "@/components/ToolbarButton";

// A floating button on wide screens; on narrow ones (asToolbar) it sits in
// the review's toolbar instead, so it never covers the page.
export default function EngineSettingsButton({
  asToolbar,
}: {
  asToolbar?: boolean;
}) {
  const [openDialog, setOpenDialog] = useState(false);

  return (
    <>
      {asToolbar ? (
        <ToolbarButton
          tooltip="Engine settings"
          icon="mdi:cog-outline"
          onClick={() => setOpenDialog(true)}
        />
      ) : (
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
      )}

      <EngineSettingsDialog
        open={openDialog}
        onClose={() => setOpenDialog(false)}
      />
    </>
  );
}
