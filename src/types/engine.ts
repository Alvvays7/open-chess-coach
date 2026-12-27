export interface EngineWorker {
  isReady: boolean;
  uci(command: string): void;
  // Send commands and collect the replies up to finalMessage. Exchanges run
  // one at a time, in order: two at once would steal each other's replies
  // (one would wait forever), and a new position sent into a running search
  // crashes Stockfish. Rejects if the worker crashes, or already has.
  send: (
    commands: string[],
    finalMessage: string,
    onNewMessage?: (messages: string[]) => void
  ) => Promise<string[]>;
  // Give up on the running search: it is told to stop and its caller never
  // hears back. The worker stays busy until the search really ends.
  abandonSearch: () => void;
  terminate: () => void;
}

export interface WorkerJob {
  commands: string[];
  finalMessage: string;
  onNewMessage?: (messages: string[]) => void;
  resolve: (messages: string[]) => void;
  reject: (error: unknown) => void;
}
