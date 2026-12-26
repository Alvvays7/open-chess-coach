import { useState } from "react";
import EngineSettingsDialog from "./engineSettingsDialog";
import { ToolbarButton } from "@/components/ToolbarButton";

// Engine settings, in the review's toolbar.
export default function EngineSettingsButton() {
  const [openDialog, setOpenDialog] = useState(false);

  return (
    <>
      <ToolbarButton
        tooltip="Engine settings"
        icon="mdi:cog-outline"
        onClick={() => setOpenDialog(true)}
      />
      <EngineSettingsDialog
        open={openDialog}
        onClose={() => setOpenDialog(false)}
      />
    </>
  );
}
