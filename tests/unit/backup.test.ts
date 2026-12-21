import { describe, expect, it } from "vitest";
import {
  backupFileName,
  buildBackup,
  parseBackup,
  readLocalData,
  REMIND_FROM_GAMES,
  replaceLocalData,
  RestoreError,
  restoreBackup,
  shouldRemindBackup,
  snoozeBackupReminder,
  summarize,
} from "@/lib/backup";

const DAY = 24 * 60 * 60 * 1000;

describe("backups", () => {
  it("keep progress and settings but never the AI key", () => {
    localStorage.setItem("coach-history", JSON.stringify([{ id: "a" }, { id: "b" }]));
    localStorage.setItem("roadmap-rating", "1500");
    localStorage.setItem(
      "ai-coach-settings",
      JSON.stringify({ providerId: "gemini", model: "m", apiKey: "SECRET" })
    );
    localStorage.setItem("iconify1", "icon cache");

    const data = readLocalData();
    expect(data["roadmap-rating"]).toBe("1500");
    expect(JSON.stringify(data)).not.toContain("SECRET");
    expect(JSON.parse(data["ai-coach-settings"]).providerId).toBe("gemini");
    expect(data).not.toHaveProperty("iconify1");
  });

  it("round-trip: a downloaded file reads back with its counts", async () => {
    localStorage.setItem("coach-history", JSON.stringify([{ id: "a" }, { id: "b" }]));
    const now = new Date("2026-12-21T10:00:00Z");
    const file = JSON.stringify(await buildBackup(now));
    const parsed = parseBackup(file);
    expect("backup" in parsed).toBe(true);
    if (!("backup" in parsed)) return;
    expect(summarize(parsed.backup)).toEqual({
      reviewedGames: 2,
      savedGames: 0,
      exportedAt: now.toISOString(),
    });
    expect(backupFileName(now)).toBe("open-chess-coach-backup-2026-12-21.json");
  });

  it("refuse files that aren't a backup, or are damaged or too new", () => {
    expect(parseBackup("not json")).toHaveProperty("error");
    expect(parseBackup('{"hello":1}')).toHaveProperty("error");
    const ok = { app: "open-chess-coach", format: 1, exportedAt: "x", localStorage: {}, savedGames: [] };
    expect(parseBackup(JSON.stringify(ok))).toHaveProperty("backup");
    expect(parseBackup(JSON.stringify({ ...ok, format: 99 }))).toMatchObject({
      error: expect.stringContaining("newer version"),
    });
    expect(parseBackup(JSON.stringify({ ...ok, localStorage: { a: 1 } }))).toMatchObject({
      error: expect.stringContaining("damaged"),
    });
  });
});

describe("the backup reminder", () => {
  const now = Date.parse("2026-12-21T10:00:00Z");

  it("waits until there are games worth keeping", () => {
    expect(shouldRemindBackup(REMIND_FROM_GAMES - 1, now)).toBe(false);
    expect(shouldRemindBackup(REMIND_FROM_GAMES, now)).toBe(true);
  });

  it("stays quiet for a month after a backup or 'Not now'", () => {
    localStorage.setItem("backup-last", String(now - 10 * DAY));
    expect(shouldRemindBackup(20, now)).toBe(false);
    localStorage.setItem("backup-last", String(now - 40 * DAY));
    expect(shouldRemindBackup(20, now)).toBe(true);
    snoozeBackupReminder(now - 5 * DAY);
    expect(shouldRemindBackup(20, now)).toBe(false);
  });
});

describe("restoring", () => {
  const backup = (savedGames: unknown[]) => ({
    app: "open-chess-coach" as const,
    format: 1,
    exportedAt: "2026-12-01T10:00:00Z",
    localStorage: { "roadmap-rating": "1700" },
    savedGames,
  });

  it("puts everything back as it was if the browser refuses partway", () => {
    localStorage.setItem("roadmap-rating", "900");
    localStorage.setItem("coach-history", "[1,2,3]");
    const setItem = localStorage.setItem;
    let writes = 0;
    localStorage.setItem = (k: string, v: string) => {
      // The 2nd write is "storage full"; the put-back after it works.
      if (++writes === 2) throw new Error("QuotaExceededError");
      setItem(k, v);
    };
    try {
      expect(() =>
        replaceLocalData({ "roadmap-rating": "1700", "coach-history": "[9]", x: "1" })
      ).toThrow(RestoreError);
    } finally {
      localStorage.setItem = setItem;
    }
    expect(localStorage.getItem("roadmap-rating")).toBe("900");
    expect(localStorage.getItem("coach-history")).toBe("[1,2,3]");
  });

  it("changes nothing when saved games can't be stored", async () => {
    // No IndexedDB here, like a browser that blocks it.
    localStorage.setItem("roadmap-rating", "900");
    await expect(restoreBackup(backup([{ pgn: "1. e4 *" }]))).rejects.toMatchObject({
      changed: false,
    });
    expect(localStorage.getItem("roadmap-rating")).toBe("900");
  });

  it("still restores progress when the backup has no saved games", async () => {
    localStorage.setItem("roadmap-rating", "900");
    await restoreBackup(backup([]));
    expect(localStorage.getItem("roadmap-rating")).toBe("1700");
  });
});
