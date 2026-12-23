// Finished analyses, kept in this browser (IndexedDB) so a game you already
// reviewed opens at once instead of being analysed again.
import { GameEval } from "@/types/eval";
import { DBSchema, IDBPDatabase, openDB } from "idb";

const MAX_GAMES = 100;

interface Entry {
  id: string;
  savedAt: number;
  gameEval: GameEval;
}

interface EvalCacheSchema extends DBSchema {
  evals: { key: string; value: Entry; indexes: { savedAt: number } };
}

let dbPromise: Promise<IDBPDatabase<EvalCacheSchema>> | null = null;
const db = () => {
  if (!dbPromise)
    dbPromise = openDB<EvalCacheSchema>("eval-cache", 1, {
      upgrade(d) {
        const store = d.createObjectStore("evals", { keyPath: "id" });
        store.createIndex("savedAt", "savedAt");
      },
      // Someone is deleting the cache ("Delete all my data"): let go of it.
      // The next use opens a new, empty one.
      blocking() {
        const closing = dbPromise;
        dbPromise = null;
        void closing?.then((d) => d.close());
      },
    });
  return dbPromise;
};

export interface EvalSettings {
  engine: string;
  depth: number;
  multiPv: number;
}

// Only an analysis made with the same engine settings counts: after changing
// them, the game is analysed again.
export const loadEval = async (
  id: string,
  want: EvalSettings
): Promise<GameEval | undefined> => {
  try {
    const entry = await (await db()).get("evals", id);
    const s = entry?.gameEval.settings;
    if (
      !entry ||
      !s ||
      s.engine !== want.engine ||
      s.depth !== want.depth ||
      s.multiPv !== want.multiPv
    )
      return undefined;
    return entry.gameEval;
  } catch {
    return undefined; // private mode or storage blocked: just analyse
  }
};

// Any saved analysis of the game, whatever the engine settings: enough to
// read facts that were added to the coach's records later.
export const loadAnyEval = async (
  id: string
): Promise<GameEval | undefined> => {
  try {
    return (await (await db()).get("evals", id))?.gameEval;
  } catch {
    return undefined;
  }
};

export const saveEval = async (id: string, gameEval: GameEval) => {
  try {
    const d = await db();
    await d.put("evals", { id, savedAt: Date.now(), gameEval });
    const count = await d.count("evals");
    if (count <= MAX_GAMES) return;
    // Forget the oldest analyses.
    const tx = d.transaction("evals", "readwrite");
    let cursor = await tx.store.index("savedAt").openCursor();
    let extra = count - MAX_GAMES;
    while (cursor && extra > 0) {
      await cursor.delete();
      extra--;
      cursor = await cursor.continue();
    }
    await tx.done;
  } catch (e) {
    console.error("Could not keep the analysis", e);
  }
};
