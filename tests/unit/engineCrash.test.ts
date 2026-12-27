// A crashed engine sends nothing more. Whoever waits for it must hear about
// it, or the review sits at the same percentage forever.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UciEngine } from "@/lib/engine/uciEngine";
import { getEngineWorker } from "@/lib/engine/worker";
import { EngineName } from "@/types/enums";

// Answers like Stockfish, until it's told to crash on its next search.
class FakeWorker {
  static all: FakeWorker[] = [];
  static crashOnSearch = false;
  onmessage?: (e: { data: string }) => void;
  private onError?: () => void;
  terminated = false;
  private best = "e2e4";
  constructor() {
    FakeWorker.all.push(this);
  }
  addEventListener(_: string, fn: () => void) {
    this.onError = fn;
  }
  terminate() {
    this.terminated = true;
  }
  crash() {
    this.onError?.();
  }
  postMessage(command: string) {
    const say = (data: string) =>
      queueMicrotask(() => this.onmessage?.({ data }));
    if (command.startsWith("position"))
      this.best = command.includes(" b ") ? "e7e5" : "e2e4";
    if (command === "uci") say("uciok");
    if (command === "isready") say("readyok");
    if (command.startsWith("go")) {
      if (FakeWorker.crashOnSearch)
        return void queueMicrotask(() => this.crash());
      say(`info depth 16 multipv 1 score cp 20 pv ${this.best}`);
      say(`bestmove ${this.best}`);
    }
  }
}

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const GAME = { fens: [START, E4], uciMoves: ["e2e4"] };
const newEngine = () => UciEngine.create(EngineName.Stockfish18Lite, "x.js");

beforeEach(() => {
  FakeWorker.all = [];
  FakeWorker.crashOnSearch = false;
  Object.assign(window, { Worker: FakeWorker });
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("a crashed worker", () => {
  it("fails what it was doing, what was waiting, and what comes later", async () => {
    const worker = getEngineWorker("x.js");
    FakeWorker.crashOnSearch = true;
    const jobs = [
      worker.send(["go depth 1"], "bestmove"),
      worker.send(["isready"], "readyok"),
    ];
    const results = await Promise.allSettled(jobs);
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    await expect(worker.send(["isready"], "readyok")).rejects.toThrow();
  });
});

describe("a crashed engine", () => {
  it("ends the review instead of leaving it hanging", async () => {
    const engine = await newEngine();
    FakeWorker.crashOnSearch = true;
    await expect(
      engine.evaluateGame({ ...GAME, workersNb: 1 })
    ).rejects.toThrow("crashed");
    expect(engine.getIsReady()).toBe(false);
  });

  it("stops every worker, also one that was still loading", async () => {
    const engine = await newEngine();
    FakeWorker.crashOnSearch = true;
    await expect(
      engine.evaluateGame({ ...GAME, workersNb: 3 })
    ).rejects.toThrow();
    await new Promise((r) => setTimeout(r, 10));
    expect(FakeWorker.all.map((w) => w.terminated)).toEqual([true, true, true]);
  });

  it("says so, once, so the page can start a new one", async () => {
    const engine = await newEngine();
    engine.onCrash = vi.fn();
    FakeWorker.crashOnSearch = true;
    const look = () => engine.look(START, { depth: 8, nodes: 1000 });
    const looks = await Promise.allSettled([look(), look(), look()]);
    expect(looks.every((l) => l.status === "rejected")).toBe(true);
    expect(engine.onCrash).toHaveBeenCalledTimes(1);
  });

  it("still finishes a normal review", async () => {
    const engine = await newEngine();
    const { positions } = await engine.evaluateGame({ ...GAME, workersNb: 2 });
    expect(positions).toHaveLength(2);
    expect(engine.getIsReady()).toBe(true);
  });
});
