import { describe, expect, it } from "vitest";
import { forgetRetiredEngines } from "@/lib/engine/retiredEngines";

const storageWith = (items: Record<string, string>): Storage => {
  const data = new Map(Object.entries(items));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
};

describe("forgetRetiredEngines", () => {
  it("forgets a removed engine, for review and for play", () => {
    const s = storageWith({
      "engine-name": '"stockfish_17_1"',
      "engine-play-name": '"stockfish_16_nnue"',
    });
    forgetRetiredEngines(s);
    expect(s.getItem("engine-name")).toBeNull();
    expect(s.getItem("engine-play-name")).toBeNull();
  });

  it("keeps Stockfish 18, 18 Lite and 11", () => {
    const s = storageWith({
      "engine-name": '"stockfish_18"',
      "engine-play-name": '"stockfish_11"',
    });
    forgetRetiredEngines(s);
    expect(s.getItem("engine-name")).toBe('"stockfish_18"');
    expect(s.getItem("engine-play-name")).toBe('"stockfish_11"');
  });

  it("forgets a value that isn't readable, and leaves other settings alone", () => {
    const s = storageWith({ "engine-name": "{oops", "engine-depth-v2": "16" });
    forgetRetiredEngines(s);
    expect(s.getItem("engine-name")).toBeNull();
    expect(s.getItem("engine-depth-v2")).toBe("16");
  });
});
