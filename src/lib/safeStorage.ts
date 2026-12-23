// Some browsers block a site's storage (all cookies blocked, some privacy
// modes): then just reading localStorage throws, and every page would crash.
// Imported first by _app: if storage is blocked, the app keeps working with
// storage that lasts until the tab closes, and says so.

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(String(key)) ?? null;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(String(key));
  }
  setItem(key: string, value: string) {
    this.data.set(String(key), String(value));
  }
}

const blocked = (get: () => unknown) => {
  try {
    get();
    return false;
  } catch {
    return true;
  }
};

export let storageBlocked = false;

if (typeof window !== "undefined") {
  if (blocked(() => window.localStorage.getItem("x"))) {
    storageBlocked = true;
    try {
      Object.defineProperty(window, "localStorage", {
        value: new MemoryStorage(),
        configurable: true,
      });
    } catch {
      // can't replace it: pages that guard their reads still work
    }
  }
  if (blocked(() => window.sessionStorage.getItem("x"))) {
    try {
      Object.defineProperty(window, "sessionStorage", {
        value: new MemoryStorage(),
        configurable: true,
      });
    } catch {
      // as above
    }
  }
  // Saved games and analyses live here: without it they just aren't kept.
  if (blocked(() => window.indexedDB)) {
    storageBlocked = true;
    try {
      Object.defineProperty(window, "indexedDB", {
        value: undefined,
        configurable: true,
      });
    } catch {
      // as above
    }
  }
}
