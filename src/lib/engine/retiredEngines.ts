// Stockfish 16, 16.1, 17 and 17.1 were removed (18 and 11 remain). A choice
// of one of them, saved by an older version or brought back by a backup, is
// forgotten when the app starts, so the default engine is used instead of a
// name nothing can load. Imported first thing by _app.
import { EngineName } from "@/types/enums";

const ENGINE_KEYS = ["engine-name", "engine-play-name"];
const KNOWN = new Set<string>(Object.values(EngineName));

export const forgetRetiredEngines = (storage: Storage) => {
  for (const key of ENGINE_KEYS) {
    const saved = storage.getItem(key);
    if (saved === null) continue;
    let name: unknown;
    try {
      name = JSON.parse(saved);
    } catch {
      name = undefined;
    }
    if (typeof name !== "string" || !KNOWN.has(name)) storage.removeItem(key);
  }
};

if (typeof window !== "undefined") forgetRetiredEngines(window.localStorage);
