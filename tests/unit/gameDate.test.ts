import { describe, expect, it } from "vitest";
import { friendlyDate, friendlyDay } from "@/lib/gameDate";

const pgnDay = (d: Date) =>
  `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;

describe("friendly dates", () => {
  it("says Today and Yesterday", () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 86_400_000);
    expect(friendlyDate(pgnDay(now))).toBe("Today");
    expect(friendlyDate(pgnDay(yesterday))).toBe("Yesterday");
    // Games with no date use when they were added, in the same words.
    expect(friendlyDay(Date.now())).toBe("Today");
  });

  it("adds the year only for other years", () => {
    expect(friendlyDate("2019.03.07")).toBe("Mar 7, 2019");
  });

  it("copes with unknown dates", () => {
    expect(friendlyDate("????.??.??")).toBeUndefined();
  });
});
