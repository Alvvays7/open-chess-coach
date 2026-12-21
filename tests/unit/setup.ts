// A small stand-in for the browser's localStorage and events, so code that
// saves to this device can run in the tests. Cleared before every test.
import { beforeEach } from "vitest";

const store = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  get length() {
    return store.size;
  },
  key: (i: number) => [...store.keys()][i] ?? null,
};
const target = new EventTarget();
Object.assign(globalThis, {
  window: {
    localStorage,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    location: { origin: "https://example.test", host: "example.test" },
  },
  localStorage,
});

beforeEach(() => store.clear());
