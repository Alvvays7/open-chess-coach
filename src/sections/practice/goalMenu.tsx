// Your daily goal and streak, behind one button.
import { useHabit } from "@/components/streakChip";
import { GOAL_OPTIONS, setDailyGoal } from "@/lib/habit";
import { Icon } from "@iconify/react";
import {
  Button,
  ButtonProps,
  ListItemText,
  Menu,
  MenuItem,
} from "@mui/material";
import { useState } from "react";

export default function GoalMenu({ sx }: { sx: ButtonProps["sx"] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const habit = useHabit();
  return (
    <>
      <Button
        variant="outlined"
        color="inherit"
        startIcon={<Icon icon="mdi:fire" />}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={sx}
      >
        Goal
      </Button>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
        transformOrigin={{ vertical: "bottom", horizontal: "right" }}
        slotProps={{ list: { dense: true, "aria-label": "Daily goal" } }}
      >
        {GOAL_OPTIONS.map((goal) => (
          <MenuItem
            key={goal}
            role="menuitemradio"
            aria-checked={habit?.goal === goal}
            selected={habit?.goal === goal}
            onClick={() => {
              setAnchor(null);
              setDailyGoal(goal);
            }}
          >
            <ListItemText
              slotProps={{ secondary: { color: "text.primary" } }}
              primary={`${goal} puzzles a day`}
              secondary={
                habit?.goal === goal &&
                `${habit.today} done today${habit.streak ? `, ${habit.streak}-day streak` : ""}`
              }
            />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
