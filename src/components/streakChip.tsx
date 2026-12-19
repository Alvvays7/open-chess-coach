// Streak + today's practice goal, shown in the top bar. Opens Practice.
import { getHabit, HABIT_EVENT, HabitStatus } from "@/lib/habit";
import { Icon } from "@iconify/react";
import {
  Box,
  ButtonBase,
  CircularProgress,
  Tooltip,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useEffect, useState } from "react";

export const useHabit = (): HabitStatus | null => {
  const [habit, setHabit] = useState<HabitStatus | null>(null);
  useEffect(() => {
    const refresh = () => setHabit(getHabit());
    refresh();
    window.addEventListener(HABIT_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(HABIT_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return habit;
};

export default function StreakChip() {
  const habit = useHabit();
  if (!habit) return null;
  const { goal, today, doneToday, streak } = habit;
  const progress = Math.min(today / goal, 1) * 100;
  const lit = streak > 0 || doneToday;

  return (
    <Tooltip
      title={
        doneToday
          ? `Daily goal done (${today}/${goal}). ${streak}-day streak!`
          : `Today: ${today}/${goal} practice puzzles${streak ? ` · ${streak}-day streak` : ""}`
      }
    >
      <ButtonBase
        component={NextLink}
        href="/practice"
        aria-label={`Practice streak ${streak} days, today ${today} of ${goal}`}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          px: 1,
          height: 32,
          borderRadius: "16px",
          border: 1,
          borderColor: "divider",
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <Icon
          icon="mdi:fire"
          height={18}
          color={lit ? "#E8833A" : undefined}
          style={lit ? undefined : { opacity: 0.45 }}
        />
        <Typography
          fontSize="0.85rem"
          fontWeight={600}
          sx={{ fontVariantNumeric: "tabular-nums" }}
        >
          {streak}
        </Typography>
        <Box
          sx={{ position: "relative", width: 16, height: 16, display: "flex" }}
        >
          <CircularProgress
            variant="determinate"
            value={100}
            size={16}
            thickness={6}
            sx={{ color: "divider", position: "absolute" }}
          />
          <CircularProgress
            variant="determinate"
            value={progress}
            size={16}
            thickness={6}
            sx={{
              color: doneToday ? "#5B8A3C" : "text.primary",
              position: "absolute",
            }}
          />
        </Box>
      </ButtonBase>
    </Tooltip>
  );
}
