// Streak + today's practice goal, shown in the top bar. Opens Practice.
import { getHabit, HABIT_EVENT, HabitStatus } from "@/lib/habit";
import { HISTORY_EVENT, loadHistory } from "@/lib/coachHistory";
import { puzzlesFrom } from "@/lib/practice";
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

// True once there's anything to practice: a new user has no puzzles yet.
const useHasPuzzles = () => {
  const [has, setHas] = useState(false);
  useEffect(() => {
    const refresh = () => setHas(puzzlesFrom(loadHistory()).length > 0);
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, []);
  return has;
};

export default function StreakChip() {
  const habit = useHabit();
  const hasPuzzles = useHasPuzzles();
  if (!habit) return null;
  const { goal, today, doneToday, streak } = habit;
  // Nothing to practice and no streak yet: the chip would only confuse.
  if (!hasPuzzles && !streak && !today) return null;
  const progress = Math.min(today / goal, 1) * 100;
  const lit = streak > 0 || doneToday;

  return (
    <Tooltip
      title={
        doneToday
          ? `Daily goal done: ${today} of ${goal} puzzles. ${streak}-day streak!`
          : streak
            ? `${streak}-day practice streak. Today: ${today} of ${goal} puzzles, solve them to keep it going.`
            : `Solve ${goal} practice puzzles today to start a streak (${today} of ${goal} done).`
      }
    >
      <ButtonBase
        component={NextLink}
        href="/practice"
        aria-label={
          streak
            ? `Practice streak: ${streak} days. Today ${today} of ${goal} puzzles.`
            : `Practice: ${today} of ${goal} puzzles today. Start a streak.`
        }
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
        {streak > 0 && (
          <Typography
            fontSize="0.85rem"
            fontWeight={600}
            sx={{ fontVariantNumeric: "tabular-nums" }}
          >
            {streak}
          </Typography>
        )}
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
