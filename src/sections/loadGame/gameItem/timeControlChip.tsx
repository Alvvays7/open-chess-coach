import { Icon } from "@iconify/react";
import { Chip, Tooltip } from "@mui/material";

interface Props {
  timeControl?: string;
}

export default function TimeControlChip({ timeControl }: Props) {
  if (!timeControl) return null;

  return (
    <Tooltip title="Time Control">
      <Chip
        icon={<Icon icon="mdi:timer-outline" />}
        label={timeControl}
        size="small"
      />
    </Tooltip>
  );
}
