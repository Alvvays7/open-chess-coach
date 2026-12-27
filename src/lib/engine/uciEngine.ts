import { EngineName, MoveClassification } from "@/types/enums";
import {
  EvaluateGameParams,
  EvaluatePositionWithUpdateParams,
  GameEval,
  PositionEval,
} from "@/types/eval";
import {
  finishedEval,
  getResultProperty,
  parseEvaluationResults,
} from "./helpers/parseResults";
import { computeAccuracy } from "./helpers/accuracy";
import { getIsStalemate, getWhoIsCheckmated, isDrawByRuleAt } from "../chess";
import { getLichessEval } from "../lichess";
import { getMovesClassification } from "./helpers/moveClassification";
import { computeEstimatedElo } from "./helpers/estimateElo";
import { EngineWorker, WorkerJob } from "@/types/engine";
import { getEngineWorker, sendCommandsToWorker } from "./worker";

// Run a job on a worker (the worker runs its exchanges one at a time).
const runJob = (
  worker: EngineWorker,
  commands: string[],
  finalMessage: string,
  onNewMessage?: (messages: string[]) => void
): Promise<string[]> =>
  sendCommandsToWorker(worker, commands, finalMessage, onNewMessage);
import { logMessageIfLocalhost } from "../helpers";

// Re-check of moves first labeled mistake or blunder: a little deeper, but
// capped so a messy game still finishes in well under a minute.
const VERIFY_EXTRA_DEPTH = 4;
const VERIFY_MAX_DEPTH = 22;
const VERIFY_MAX_POSITIONS = 6;
// Capped by work, not time: a time cap gives different answers on a busy or
// slow computer, so the same move could get a different label.
const VERIFY_MAX_NODES = 2_500_000;

// Stockfish's own scale from Elo to skill level.
export const skillLevelForElo = (elo: number): number =>
  Math.min(
    20,
    Math.round(Math.pow(Math.max(0, (elo - 1346.6) / 143.4), 1 / 0.806))
  );

export class UciEngine {
  public readonly name: EngineName;
  private workers: EngineWorker[] = [];
  private workerQueue: WorkerJob[] = [];
  private isReady = false;
  private isShutdown = false;
  // Called when its last worker crashes: this engine is of no more use.
  public onCrash?: () => void;
  private enginePath: string;
  private customEngineInit?:
    | ((worker: EngineWorker) => Promise<void>)
    | undefined = undefined;
  private multiPv = 3;
  private elo: number | undefined = undefined;

  private constructor(
    engineName: EngineName,
    enginePath: string,
    customEngineInit: UciEngine["customEngineInit"]
  ) {
    this.name = engineName;
    this.enginePath = enginePath;
    this.customEngineInit = customEngineInit;
  }

  public static async create(
    engineName: EngineName,
    enginePath: string,
    customEngineInit?: UciEngine["customEngineInit"]
  ): Promise<UciEngine> {
    const engine = new UciEngine(engineName, enginePath, customEngineInit);

    await engine.addNewWorker();
    engine.isReady = true;

    return engine;
  }

  private acquireWorker(): EngineWorker | undefined {
    for (const worker of this.workers) {
      if (!worker.isReady) continue;

      worker.isReady = false;
      return worker;
    }

    return undefined;
  }

  private async releaseWorker(worker: EngineWorker) {
    const nextJob = this.workerQueue.shift();
    if (!nextJob) {
      worker.isReady = true;
      return;
    }

    try {
      const res = await runJob(
        worker,
        nextJob.commands,
        nextJob.finalMessage,
        nextJob.onNewMessage
      );
      this.releaseWorker(worker);
      nextJob.resolve(res);
    } catch (error) {
      this.dropWorker(worker, error);
      nextJob.reject(error);
    }
  }

  // A crashed worker is thrown away. With none left, nobody will ever run the
  // waiting jobs, so they fail too.
  private dropWorker(worker: EngineWorker, error: unknown) {
    if (!this.workers.includes(worker)) return;
    this.workers = this.workers.filter((w) => w !== worker);
    worker.terminate();
    if (this.workers.length) return;

    this.isReady = false;
    const lostJobs = this.workerQueue;
    this.workerQueue = [];
    for (const job of lostJobs) job.reject(error);
    if (!this.isShutdown) this.onCrash?.();
  }

  private async setMultiPv(multiPv: number) {
    if (multiPv === this.multiPv) return;

    if (multiPv < 2 || multiPv > 6) {
      throw new Error(`Invalid MultiPV value : ${multiPv}`);
    }

    await this.sendCommandsToEachWorker(
      [`setoption name MultiPV value ${multiPv}`, "isready"],
      "readyok"
    );

    this.multiPv = multiPv;
  }

  private async setElo(elo: number) {
    if (elo === this.elo) return;

    if (elo < 1320 || elo > 3190) {
      throw new Error(`Invalid Elo value : ${elo}`);
    }

    await this.sendCommandsToEachWorker(
      ["setoption name UCI_LimitStrength value true", "isready"],
      "readyok"
    );

    // Stockfish 11 has no Elo setting, only skill levels 0 to 20. The others
    // go by the Elo and ignore the level.
    await this.sendCommandsToEachWorker(
      [
        `setoption name UCI_Elo value ${elo}`,
        `setoption name Skill Level value ${skillLevelForElo(elo)}`,
        "isready",
      ],
      "readyok"
    );

    this.elo = elo;
  }

  public getIsReady(): boolean {
    return this.isReady;
  }

  private throwErrorIfNotReady() {
    if (!this.isReady) {
      throw new Error(`${this.name} is not ready`);
    }
  }

  public shutdown(): void {
    this.isReady = false;
    this.isShutdown = true;
    this.workerQueue = [];

    for (const worker of this.workers) {
      this.terminateWorker(worker);
    }
    this.workers = [];
  }

  private terminateWorker(worker: EngineWorker) {
    console.log(`Terminating worker from ${this.enginePath}`);
    worker.isReady = false;
    worker.uci("quit");
    worker.terminate();
  }

  // Stops run one after another. Two at once could free a worker that a new
  // job had just taken, so it got a second search while still thinking, and
  // the engine crashed.
  private stopChain: Promise<void> = Promise.resolve();
  // Bumped by every stop and every new evaluation: an evaluation that sees a
  // different number after waiting has been overtaken and starts no search.
  private evalGeneration = 0;

  public stopAllCurrentJobs(): Promise<void> {
    this.evalGeneration++;
    return this.queueStop();
  }

  private queueStop(): Promise<void> {
    this.stopChain = this.stopChain
      .catch(() => undefined)
      .then(() => this.stopAllCurrentJobsNow());
    return this.stopChain;
  }

  private async stopAllCurrentJobsNow(): Promise<void> {
    const abandonedJobs = [...this.workerQueue];
    this.workerQueue = [];

    for (const worker of this.workers) {
      worker.abandonSearch();
    }

    for (const job of abandonedJobs) {
      job.resolve([]);
    }

    await this.sendCommandsToEachWorker(["stop", "isready"], "readyok");

    for (const worker of this.workers) {
      this.releaseWorker(worker);
    }
  }

  private async sendCommands(
    commands: string[],
    finalMessage: string,
    onNewMessage?: (messages: string[]) => void
  ): Promise<string[]> {
    if (!this.workers.length) throw new Error(`${this.name} has stopped`);
    const worker = this.acquireWorker();

    if (!worker) {
      return new Promise((resolve, reject) => {
        this.workerQueue.push({
          commands,
          finalMessage,
          onNewMessage,
          resolve,
          reject,
        });
      });
    }

    try {
      const res = await runJob(worker, commands, finalMessage, onNewMessage);
      this.releaseWorker(worker);
      return res;
    } catch (error) {
      this.dropWorker(worker, error);
      throw error;
    }
  }

  private async sendCommandsToEachWorker(
    commands: string[],
    finalMessage: string,
    onNewMessage?: (messages: string[]) => void
  ): Promise<void> {
    await Promise.all(
      this.workers.map(async (worker) => {
        try {
          await runJob(worker, commands, finalMessage, onNewMessage);
          this.releaseWorker(worker);
        } catch (error) {
          this.dropWorker(worker, error);
          if (!this.workers.length) throw error;
        }
      })
    );
  }

  private async addNewWorker() {
    const worker = getEngineWorker(this.enginePath);

    try {
      await sendCommandsToWorker(worker, ["uci"], "uciok");
      await sendCommandsToWorker(
        worker,
        [`setoption name MultiPV value ${this.multiPv}`, "isready"],
        "readyok"
      );
      await this.customEngineInit?.(worker);
      await sendCommandsToWorker(worker, ["ucinewgame", "isready"], "readyok");
    } catch (error) {
      worker.terminate();
      throw error;
    }
    // Shut down while this one was loading: nobody would stop it later.
    if (this.isShutdown) return worker.terminate();

    this.workers.push(worker);
    this.releaseWorker(worker);
  }

  private async setWorkersNb(workersNb: number) {
    if (workersNb === this.workers.length) return;

    if (workersNb < 1) {
      throw new Error(
        `Number of workers must be greater than 0, got ${workersNb} instead`
      );
    }

    if (workersNb < this.workers.length) {
      const workersToRemove = this.workers.slice(workersNb);
      this.workers = this.workers.slice(0, workersNb);

      for (const worker of workersToRemove) {
        this.terminateWorker(worker);
      }
      return;
    }

    const workersNbToCreate = workersNb - this.workers.length;

    await Promise.all(
      new Array(workersNbToCreate).fill(0).map(() => this.addNewWorker())
    );
  }

  // Rejects if the engine crashes on the way. It's shut down then: start a new
  // one to try again.
  public async evaluateGame(params: EvaluateGameParams): Promise<GameEval> {
    this.throwErrorIfNotReady();
    try {
      return await this.evaluateWholeGame(params);
    } catch (error) {
      this.shutdown();
      throw error;
    }
  }

  private async evaluateWholeGame({
    fens,
    uciMoves,
    depth = 16,
    multiPv = this.multiPv,
    setEvaluationProgress,
    playersRatings,
    workersNb = 1,
  }: EvaluateGameParams): Promise<GameEval> {
    this.isReady = false;
    setEvaluationProgress?.(1);

    await this.setMultiPv(multiPv);
    await this.sendCommandsToEachWorker(["ucinewgame", "isready"], "readyok");
    // Extra workers join as they load. One that can't isn't needed.
    this.setWorkersNb(workersNb).catch(() => {});

    const positions: PositionEval[] = new Array(fens.length);
    let completed = 0;

    const updateEval = (index: number, positionEval: PositionEval) => {
      completed++;
      positions[index] = positionEval;
      const progress = completed / fens.length;
      setEvaluationProgress?.(99 - Math.exp(-4 * progress) * 99);
    };

    await Promise.all(
      fens.map(async (fen, i) => {
        const whoIsCheckmated = getWhoIsCheckmated(fen);
        if (whoIsCheckmated) {
          updateEval(i, finishedEval(whoIsCheckmated));
          return;
        }

        // Stalemate, or the game ends here in a draw by rule: it's 0.
        const isStalemate =
          getIsStalemate(fen) ||
          (i === fens.length - 1 && !!isDrawByRuleAt(fens, i));
        if (isStalemate) {
          updateEval(i, finishedEval());
          return;
        }

        const result = await this.evaluatePosition(fen, depth);
        updateEval(i, result);
      })
    );

    // Double-check moves labeled mistake or blunder with a deeper search.
    // A shallow search can miss a deep tactic (e.g. a queen sacrifice that forces
    // mate) and wrongly call a brilliant move a blunder.
    const positionsWithClassification = await this.verifyCriticalMoves(
      positions,
      uciMoves,
      fens,
      depth
    );

    await this.setWorkersNb(1);
    this.isReady = true;
    const accuracy = computeAccuracy(positions);
    const estimatedElo = computeEstimatedElo(
      positions,
      playersRatings?.white,
      playersRatings?.black
    );

    return {
      positions: positionsWithClassification,
      estimatedElo,
      accuracy,
      settings: {
        engine: this.name,
        date: new Date().toISOString(),
        depth,
        multiPv,
      },
    };
  }

  private async verifyCriticalMoves(
    positions: PositionEval[],
    uciMoves: string[],
    fens: string[],
    depth: number
  ): Promise<PositionEval[]> {
    const verifyDepth = Math.min(depth + VERIFY_EXTRA_DEPTH, VERIFY_MAX_DEPTH);
    const classified = getMovesClassification(positions, uciMoves, fens);
    if (verifyDepth <= depth) return classified;

    // Blunders first, then mistakes. Re-search the position after the move:
    // that is where a missed deep tactic makes the move look bad.
    const flagged = (kind: MoveClassification) =>
      classified
        .map((position, i) => ({ position, i }))
        .filter(
          ({ position, i }) =>
            i > 0 &&
            position.moveClassification === kind &&
            positions[i]?.lines[0]?.depth !== 0
        )
        .map(({ i }) => i);
    const toCheck = [
      ...flagged(MoveClassification.Blunder),
      ...flagged(MoveClassification.Mistake),
    ].slice(0, VERIFY_MAX_POSITIONS);
    if (!toCheck.length) return classified;

    await Promise.all(
      toCheck.map(async (idx) => {
        positions[idx] = await this.evaluatePosition(
          fens[idx],
          verifyDepth,
          VERIFY_MAX_NODES
        );
      })
    );

    return getMovesClassification(positions, uciMoves, fens);
  }

  // Same position, same answer: the engine's memory (hash) is cleared first,
  // so the result doesn't depend on which positions this worker saw before.
  private async evaluatePosition(
    fen: string,
    depth = 16,
    maxNodes?: number
  ): Promise<PositionEval> {
    const go = maxNodes
      ? `go depth ${depth} nodes ${maxNodes}`
      : `go depth ${depth}`;
    const results = await this.sendCommands(
      ["ucinewgame", `position fen ${fen}`, go],
      "bestmove"
    );

    return parseEvaluationResults(results, fen);
  }

  public async evaluatePositionWithUpdate({
    fen,
    depth = 16,
    multiPv = this.multiPv,
    setPartialEval,
    useCloud = true,
  }: EvaluatePositionWithUpdateParams): Promise<PositionEval> {
    this.throwErrorIfNotReady();

    const lichessEvalPromise: Promise<PositionEval> = useCloud
      ? getLichessEval(fen, multiPv)
      : Promise.resolve({ lines: [] });

    const generation = ++this.evalGeneration;
    const overtaken = () => generation !== this.evalGeneration;
    await this.queueStop();
    if (overtaken()) return { lines: [] };
    await this.setMultiPv(multiPv);
    if (overtaken()) return { lines: [] };

    let lastUpdate = 0;
    const THROTTLE_MS = 60; // Limit UI updates to ~16 updates per second to avoid performance issues

    const onNewMessage = (messages: string[]) => {
      if (!setPartialEval) return;

      const now = performance.now();
      if (now < lastUpdate + THROTTLE_MS) return;
      lastUpdate = now;

      const parsedResults = parseEvaluationResults(messages, fen);
      setPartialEval(parsedResults);
    };

    logMessageIfLocalhost(`Evaluating position: ${fen}`);

    const lichessEval = await lichessEvalPromise;
    if (
      lichessEval.lines.length >= multiPv &&
      lichessEval.lines[0].depth >= depth
    ) {
      setPartialEval?.(lichessEval);
      return lichessEval;
    }
    if (overtaken()) return { lines: [] };

    const results = await this.sendCommands(
      [`position fen ${fen}`, `go depth ${depth}`],
      "bestmove",
      onNewMessage
    );

    return parseEvaluationResults(results, fen);
  }

  public async getEngineNextMove(
    fen: string,
    elo: number,
    depth = 16
  ): Promise<string | undefined> {
    this.throwErrorIfNotReady();

    await this.stopAllCurrentJobs();
    await this.setElo(elo);

    logMessageIfLocalhost(`Evaluating position: ${fen}`);

    const results = await this.sendCommands(
      [`position fen ${fen}`, `go depth ${depth}`],
      "bestmove"
    );

    const moveResult = results.find((result) => result.startsWith("bestmove"));
    const move = getResultProperty(moveResult ?? "", "bestmove");
    if (!move) {
      throw new Error("No move found");
    }

    return move === "(none)" ? undefined : move;
  }

  // One look at a position, for playing the coach: the best lines at full
  // strength, and the move Stockfish would pick at `elo` if one is given.
  // (It weakens only that pick, never the lines.) For an engine with a single
  // worker, since each look sets how many lines it wants.
  public async look(
    fen: string,
    {
      depth,
      nodes,
      multiPv = 3,
      elo,
    }: { depth: number; nodes: number; multiPv?: number; elo?: number }
  ): Promise<{ position: PositionEval; pick?: string }> {
    this.throwErrorIfNotReady();
    if (elo) await this.setElo(elo);
    this.multiPv = multiPv;

    const results = await this.sendCommands(
      [
        `setoption name MultiPV value ${multiPv}`,
        `position fen ${fen}`,
        `go depth ${depth} nodes ${nodes}`,
      ],
      "bestmove"
    );

    const { lines, bestMove } = parseEvaluationResults(results, fen);
    return { position: { lines, bestMove: lines[0]?.pv[0] }, pick: bestMove };
  }
}
