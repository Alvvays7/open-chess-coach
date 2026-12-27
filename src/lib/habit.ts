// Daily practice goal and streak. A day counts when you finish your goal of
// practice puzzles. Stored on this device only.

interface HabitState {
  goal: number;
  days: Record<string, number>; // "YYYY-MM-DD" (local) -> puzzles finished
  // The goal on each of those days, so a new goal leaves the past alone.
  goals: Record<string, number>;
}

const KEY = "practice-habit";
export const HABIT_EVENT = "practice-habit-changed";
export const GOAL_OPTIONS = [3, 5, 10];

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

const load = (): HabitState => {
  const fallback = { goal: 5, days: {}, goals: {} };
  if (typeof window === "undefined") return fallback;
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return fallback;
  }
};

const save = (s: HabitState) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage is full: the puzzle is still solved, the day just isn't kept.
  }
  window.dispatchEvent(new Event(HABIT_EVENT));
};

// Days kept by older versions have no goal of their own: they get the one
// that counted until now.
const goalOn = (s: HabitState, day: string) => s.goals[day] ?? s.goal;

export const setDailyGoal = (goal: number) => {
  const s = load();
  const today = dayKey(new Date());
  const goals: HabitState["goals"] = {};
  for (const day of Object.keys(s.days))
    if (day !== today) goals[day] = goalOn(s, day);
  save({ ...s, goal, goals });
};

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
  const met = (d: Date) => {
    const day = dayKey(d);
    return (s.days[day] ?? 0) >= goalOn(s, day);
  };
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
