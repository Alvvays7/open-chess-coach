// The practice streak: a new daily goal must not change the days before it.
import { describe, expect, it, vi } from "vitest";
import { countPracticeDone, getHabit, setDailyGoal } from "@/lib/habit";
import { recordAttempt } from "@/lib/practice";

const dayKey = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const saveDays = (done: number[]) =>
  localStorage.setItem(
    "practice-habit",
    JSON.stringify({
      goal: 5,
      days: Object.fromEntries(done.map((n, i) => [dayKey(i + 1), n])),
    })
  );

describe("practice streak", () => {
  it("keeps the days you earned when the goal goes up", () => {
    saveDays([5, 5, 5, 5, 5, 5]);
    expect(getHabit().streak).toBe(6);
    setDailyGoal(10);
    expect(getHabit().streak).toBe(6);
  });

  it("doesn't hand out days you missed when the goal goes down", () => {
    saveDays([5, 3, 5]);
    setDailyGoal(3);
    expect(getHabit().streak).toBe(1);
    setDailyGoal(10);
    expect(getHabit().streak).toBe(1);
  });

  it("counts today by the new goal", () => {
    saveDays([5]);
    for (let i = 0; i < 3; i++) countPracticeDone();
    expect(getHabit()).toMatchObject({ doneToday: false, streak: 1 });
    setDailyGoal(3);
    expect(getHabit()).toMatchObject({ doneToday: true, streak: 2 });
  });
});

describe("full storage", () => {
  it("never gets in the way of a solved puzzle", () => {
    const full = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    try {
      expect(() => recordAttempt("a:1", true)).not.toThrow();
      expect(() => countPracticeDone()).not.toThrow();
      expect(() => setDailyGoal(3)).not.toThrow();
    } finally {
      full.mockRestore();
    }
  });
});
