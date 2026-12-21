import { describe, expect, it } from "vitest";
import {
  backupFileName,
  buildBackup,
  parseBackup,
  readLocalData,
  REMIND_FROM_GAMES,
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
