export interface EngineWorker {
  isReady: boolean;
  uci(command: string): void;
  listen: (data: string) => void;
  terminate: () => void;
  // Resolves once no search is running, stopping one if needed. Stockfish
  // answers "isready" at once even mid-search, so only its "bestmove" shows
  // that a search has really ended.
  waitIdle: () => Promise<void>;
}

export interface WorkerJob {
  commands: string[];
  finalMessage: string;
  onNewMessage?: (messages: string[]) => void;
  resolve: (messages: string[]) => void;
}
