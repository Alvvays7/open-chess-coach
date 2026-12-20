import { asset } from "@/lib/asset";
import { EngineWorker } from "@/types/engine";
import { isIosDevice, isMobileDevice } from "./shared";

export const getEngineWorker = (enginePath: string): EngineWorker => {
  console.log(`Creating worker from ${enginePath}`);

  const worker = new window.Worker(asset(enginePath));

  interface Exchange {
    commands: string[];
    finalMessage: string;
    onNewMessage?: (messages: string[]) => void;
    resolve: (messages: string[]) => void;
    messages: string[];
    isSearch: boolean;
    abandoned: boolean;
  }
  let current: Exchange | null = null;
  const pending: Exchange[] = [];

  const startNext = () => {
    if (current) return;
    const next = pending.shift();
    if (!next) return;
    current = next;
    for (const command of next.commands) worker.postMessage(command);
  };

  const engineWorker: EngineWorker = {
    isReady: false,
    uci: (command: string) => worker.postMessage(command),
    send: (commands, finalMessage, onNewMessage) =>
      new Promise((resolve) => {
        pending.push({
          commands,
          finalMessage,
          onNewMessage,
          resolve,
          messages: [],
          isSearch: commands.some((c) => c.startsWith("go")),
          abandoned: false,
        });
        startNext();
      }),
    abandonSearch: () => {
      if (!current?.isSearch || current.abandoned) return;
      current.abandoned = true;
      worker.postMessage("stop");
    },
    terminate: () => {
      current = null;
      pending.length = 0;
      worker.terminate();
    },
  };

  worker.onmessage = (event) => {
    const data = String(event.data);
    const ex = current;
    if (!ex) return;
    if (!ex.abandoned) {
      ex.messages.push(data);
      ex.onNewMessage?.(ex.messages);
    }
    if (data.startsWith(ex.finalMessage)) {
      current = null;
      if (!ex.abandoned) ex.resolve(ex.messages);
      startNext();
    }
  };
  // A crashed worker sends nothing more: drop what it was doing.
  worker.addEventListener("error", () => {
    current = null;
    pending.length = 0;
  });

  return engineWorker;
};

export const sendCommandsToWorker = (
  worker: EngineWorker,
  commands: string[],
  finalMessage: string,
  onNewMessage?: (messages: string[]) => void
): Promise<string[]> => worker.send(commands, finalMessage, onNewMessage);

export const getRecommendedWorkersNb = (): number => {
  const maxWorkersNbFromThreads = Math.max(
    1,
    Math.round(navigator.hardwareConcurrency - 4),
    Math.floor((navigator.hardwareConcurrency * 2) / 3)
  );

  const maxWorkersNbFromMemory =
    "deviceMemory" in navigator && typeof navigator.deviceMemory === "number"
      ? Math.max(1, Math.round(navigator.deviceMemory))
      : 4;

  const maxWorkersNbFromDevice = isIosDevice() ? 2 : isMobileDevice() ? 4 : 8;

  return Math.min(
    maxWorkersNbFromThreads,
    maxWorkersNbFromMemory,
    maxWorkersNbFromDevice
  );
};
