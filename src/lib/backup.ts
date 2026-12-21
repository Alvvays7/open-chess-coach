// "Download my backup" / "Restore from backup": everything the app remembers,
// in one file the person keeps. No account, no server.
//
// In the file: every setting and all progress (localStorage) and the saved
// games. Left out: the AI key (a backup file gets copied and shared, a key
// must not travel with it), icon caches, and finished analyses, which are big
// and come back by themselves: a reviewed game is analysed again when opened.
import { openDB } from "idb";

export const BACKUP_APP = "open-chess-coach";
export const BACKUP_FORMAT = 1;
export const LAST_BACKUP_KEY = "backup-last";
const AI_KEY = "ai-coach-settings";

export interface Backup {
  app: typeof BACKUP_APP;
  format: number;
  exportedAt: string;
  localStorage: Record<string, string>;
  savedGames: unknown[];
}

const skipKey = (k: string) => k.startsWith("iconify");

const storedKeys = (): string[] => {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k !== null) keys.push(k);
  }
  return keys;
};

// The AI settings without the key itself.
const withoutKey = (raw: string): string | undefined => {
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== "object") return undefined;
    return JSON.stringify({ ...s, apiKey: "" });
  } catch {
    return undefined;
  }
};

const gamesDb = () =>
  openDB("games", 1, {
    upgrade(db) {
      db.createObjectStore("games", { keyPath: "id", autoIncrement: true });
    },
  });

export const readLocalData = (): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const k of storedKeys()) {
    if (skipKey(k)) continue;
    const v = localStorage.getItem(k);
    if (v === null) continue;
    if (k === AI_KEY) {
      const safe = withoutKey(v);
      if (safe) out[k] = safe;
    } else out[k] = v;
  }
  return out;
};

export const buildBackup = async (now = new Date()): Promise<Backup> => {
  let savedGames: unknown[] = [];
  try {
    savedGames = await (await gamesDb()).getAll("games");
  } catch {
    // storage blocked: back up the rest
  }
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: now.toISOString(),
    localStorage: readLocalData(),
    savedGames,
  };
};

export const backupFileName = (now = new Date()) =>
  `open-chess-coach-backup-${now.toISOString().slice(0, 10)}.json`;

export const downloadBackup = async () => {
  const now = new Date();
  const backup = await buildBackup(now);
  const blob = new Blob([JSON.stringify(backup)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = backupFileName(now);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  localStorage.setItem(LAST_BACKUP_KEY, JSON.stringify(now.getTime()));
};

// Checks a file is one of our backups; the reason in plain words if not.
export const parseBackup = (
  text: string
): { backup: Backup } | { error: string } => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "This file isn't an Open Chess Coach backup." };
  }
  const b = data as Partial<Backup> | null;
  if (!b || typeof b !== "object" || b.app !== BACKUP_APP)
    return { error: "This file isn't an Open Chess Coach backup." };
  if (typeof b.format !== "number" || b.format > BACKUP_FORMAT)
    return {
      error:
        "This backup was made by a newer version of the app. Reload the page and try again.",
    };
  if (
    !b.localStorage ||
    typeof b.localStorage !== "object" ||
    Object.values(b.localStorage).some((v) => typeof v !== "string") ||
    !Array.isArray(b.savedGames)
  )
    return { error: "This backup file is damaged, so nothing was changed." };
  return { backup: b as Backup };
};

export interface BackupSummary {
  reviewedGames: number;
  savedGames: number;
  exportedAt: string;
}

export const summarize = (b: Backup): BackupSummary => {
  let reviewedGames = 0;
  try {
    const h = JSON.parse(b.localStorage["coach-history"] ?? "[]");
    if (Array.isArray(h)) reviewedGames = h.length;
  } catch {
    // counted as none
  }
  return {
    reviewedGames,
    savedGames: b.savedGames.length,
    exportedAt: b.exportedAt,
  };
};

// Replaces what this browser has with the backup. If this browser already
// has an AI key, its AI settings stay as they are (backups never hold a key).
export const restoreBackup = async (b: Backup) => {
  const currentAi = localStorage.getItem(AI_KEY);
  let hasKey = false;
  try {
    hasKey = !!currentAi && !!JSON.parse(currentAi).apiKey;
  } catch {
    // no key to keep
  }

  for (const k of storedKeys()) if (!skipKey(k)) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(b.localStorage))
    if (!skipKey(k)) localStorage.setItem(k, v);
  if (hasKey) localStorage.setItem(AI_KEY, currentAi as string);
  // You have a backup as of that day.
  const at = Date.parse(b.exportedAt);
  if (!Number.isNaN(at))
    localStorage.setItem(LAST_BACKUP_KEY, JSON.stringify(at));

  const db = await gamesDb();
  const tx = db.transaction("games", "readwrite");
  await tx.store.clear();
  for (const g of b.savedGames) await tx.store.put(g);
  await tx.done;
  db.close();
};

// When the last backup was made, or null for never.
export const lastBackupAt = (): number | null => {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_BACKUP_KEY) ?? "null");
    return typeof v === "number" ? v : null;
  } catch {
    return null;
  }
};

// The Coach page reminds you once there's something worth keeping and no
// recent backup. "Not now" quiets it for a month.
const REMIND_SNOOZE_KEY = "backup-reminder-snoozed";
const MONTH = 30 * 24 * 60 * 60 * 1000;
export const REMIND_FROM_GAMES = 5;

export const shouldRemindBackup = (reviewedGames: number, now = Date.now()) => {
  if (reviewedGames < REMIND_FROM_GAMES) return false;
  const last = lastBackupAt();
  if (last !== null && now - last < MONTH) return false;
  const snoozed = Number(localStorage.getItem(REMIND_SNOOZE_KEY));
  return !(snoozed && now - snoozed < MONTH);
};

export const snoozeBackupReminder = (now = Date.now()) =>
  localStorage.setItem(REMIND_SNOOZE_KEY, String(now));
