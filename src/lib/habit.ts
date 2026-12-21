// Daily practice goal and streak. A day counts when you finish your goal of
// practice puzzles. Stored on this device only.

interface HabitState {
  goal: number;
  days: Record<string, number>; // "YYYY-MM-DD" (local) -> puzzles finished
}

const KEY = "practice-habit";
export const HABIT_EVENT = "practice-habit-changed";
export const GOAL_OPTIONS = [3, 5, 10];

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

const load = (): HabitState => {
  const fallback = { goal: 5, days: {} };
  if (typeof window === "undefined") return fallback;
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return fallback;
  }
};

const save = (s: HabitState) => {
  localStorage.setItem(KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(HABIT_EVENT));
};

export const setDailyGoal = (goal: number) => save({ ...load(), goal });

// Call when a practice puzzle is solved (showing the answer doesn't count).
export const countPracticeDone = () => {
  const s = load();
  const today = dayKey(new Date());
  save({ ...s, days: { ...s.days, [today]: (s.days[today] ?? 0) + 1 } });
};

export interface HabitStatus {
  goal: number;
  today: number;
  doneToday: boolean;
  streak: number; // days in a row the goal was met, up to today
}

export const getHabit = (): HabitStatus => {
  const s = load();
  const met = (d: Date) => (s.days[dayKey(d)] ?? 0) >= s.goal;
  const now = new Date();
  const today = s.days[dayKey(now)] ?? 0;

  // Today still counts toward the streak while it's in progress.
  let streak = 0;
  const d = new Date(now);
  if (!met(d)) d.setDate(d.getDate() - 1);
  while (met(d)) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return { goal: s.goal, today, doneToday: today >= s.goal, streak };
};
