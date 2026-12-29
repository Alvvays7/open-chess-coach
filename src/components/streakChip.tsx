// Streak + today's practice goal, shown in the top bar. Opens Practice.
import { getHabit, HABIT_EVENT, HabitStatus } from "@/lib/habit";
import { HISTORY_EVENT } from "@/lib/coachHistory";
import { loadPuzzles } from "@/lib/practice";
import { Icon } from "@iconify/react";
import { ButtonBase, Tooltip, Typography } from "@mui/material";
import NextLink from "next/link";
import { useEffect, useRef, useState } from "react";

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
    const refresh = () => setHas(loadPuzzles().length > 0);
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, []);
  return has;
};

export default function StreakChip() {
  const habit = useHabit();
  const hasPuzzles = useHasPuzzles();
  // A short pulse the moment today's goal is reached (not on every page).
  const reached = habit?.doneToday ?? false;
  const wasReached = useRef<boolean | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    if (wasReached.current === false && reached) setCelebrate(true);
    if (habit) wasReached.current = reached;
  }, [habit, reached]);
  if (!habit) return null;
  const { goal, today, doneToday, streak } = habit;
  // Nothing to practice and no streak yet: the chip would only confuse.
  if (!hasPuzzles && !streak && !today) return null;
  const lit = streak > 0 || doneToday;
  const long = `${streak}${today}/${goal}`.length > 4;

  return (
    <Tooltip
      title={
        doneToday
          ? `Daily goal done: ${today} of ${goal} puzzles. ${streak}-day streak.`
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
        onAnimationEnd={() => setCelebrate(false)}
        sx={{
          animation: celebrate ? "occPulse 600ms ease-out 2" : undefined,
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
            fontSize="0.875rem"
            fontWeight={600}
            sx={{ fontVariantNumeric: "tabular-nums" }}
          >
            {streak}
          </Typography>
        )}
        <Typography
          fontSize="0.8rem"
          color={doneToday ? "success.main" : "text.secondary"}
          sx={{
            fontVariantNumeric: "tabular-nums",
            // When a phone's top bar has no room for both, the streak stays.
            [`@media (max-width: ${long ? 429 : 389}px)`]: streak
              ? { display: "none" }
              : {},
          }}
        >
          {streak > 0 ? "· " : ""}
          {today}/{goal}
        </Typography>
      </ButtonBase>
    </Tooltip>
  );
}
