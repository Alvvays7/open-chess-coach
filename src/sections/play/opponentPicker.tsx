import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { Icon } from "@iconify/react";
import { useAtom } from "jotai";
import { opponentAtom } from "./states";

export default function OpponentPicker() {
  const [opponent, setOpponent] = useAtom(opponentAtom);

  return (
    <ToggleButtonGroup
      exclusive
      fullWidth
      size="small"
      value={opponent}
      onChange={(_, value) => value && setOpponent(value)}
      aria-label="Who to play"
      sx={{ "& .MuiToggleButton-root": { textTransform: "none", gap: 0.75 } }}
    >
      <ToggleButton value="coach">
        <Icon icon="mdi:account-school-outline" height={18} />
        Play the coach
      </ToggleButton>
      <ToggleButton value="stockfish">
        <Icon icon="mdi:robot-outline" height={17} />
        Play Stockfish
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
