import { isWasmSupported } from "@/lib/engine/shared";
import { Stockfish11 } from "@/lib/engine/stockfish11";
import { Stockfish18 } from "@/lib/engine/stockfish18";
import { UciEngine } from "@/lib/engine/uciEngine";
import { EngineName } from "@/types/enums";
import { useEffect, useState } from "react";

// Changing restartKey throws the engine away and starts a fresh one, which
// is how a half-done review of a game that's no longer open gets dropped.
export const useEngine = (
  engineName: EngineName | undefined,
  restartKey = 0
) => {
  const [engine, setEngine] = useState<UciEngine | null>(null);

  useEffect(() => {
    let isMounted = true;
    let created: UciEngine | null = null;
    if (!engineName) return;

    if (engineName !== EngineName.Stockfish11 && !isWasmSupported()) {
      return;
    }

    pickEngine(engineName).then((newEngine) => {
      if (!isMounted) {
        newEngine.shutdown();
        return;
      }

      created = newEngine;
      setEngine(newEngine);
    });

    // Leaving the page (or switching engines) stops this engine: otherwise
    // its workers stay in memory and a half-done review keeps running.
    return () => {
      isMounted = false;
      created?.shutdown();
      setEngine((prev) => (prev === created ? null : prev));
    };
  }, [engineName, restartKey]);

  return engine;
};

export const pickEngine = (engine: EngineName): Promise<UciEngine> => {
  switch (engine) {
    case EngineName.Stockfish18:
      return Stockfish18.create(false);
    case EngineName.Stockfish18Lite:
      return Stockfish18.create(true);
    case EngineName.Stockfish11:
      return Stockfish11.create();
  }
};
