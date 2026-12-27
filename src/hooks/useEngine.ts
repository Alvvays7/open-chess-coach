import { isWasmSupported } from "@/lib/engine/shared";
import { Stockfish11 } from "@/lib/engine/stockfish11";
import { Stockfish18 } from "@/lib/engine/stockfish18";
import { UciEngine } from "@/lib/engine/uciEngine";
import { EngineName } from "@/types/enums";
import { useCallback, useEffect, useRef, useState } from "react";

// A crashed engine is replaced, but not forever: a position that crashes it
// every time would keep the phone busy for nothing.
const MAX_CRASHES = 3;

// `failed`: it couldn't be downloaded, or it kept crashing. Nothing more
// happens until `retry`.
// Changing restartKey throws the engine away and starts a fresh one, which
// is how a half-done review of a game that's no longer open gets dropped.
export const useEngine = (
  engineName: EngineName | undefined,
  restartKey = 0
) => {
  const [engine, setEngine] = useState<UciEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const crashes = useRef(0);

  useEffect(() => {
    let isMounted = true;
    let created: UciEngine | null = null;
    setFailed(false);
    if (!engineName) return;

    if (engineName !== EngineName.Stockfish11 && !isWasmSupported()) {
      return;
    }

    pickEngine(engineName)
      .then((newEngine) => {
        if (!isMounted) {
          newEngine.shutdown();
          return;
        }

        created = newEngine;
        newEngine.onCrash = () => {
          if (!isMounted) return;
          if (++crashes.current <= MAX_CRASHES) return setAttempt((n) => n + 1);
          setEngine(null);
          setFailed(true);
        };
        setEngine(newEngine);
      })
      .catch((e) => {
        console.error("The engine could not start", e);
        if (isMounted) setFailed(true);
      });

    // Leaving the page (or switching engines) stops this engine: otherwise
    // its workers stay in memory and a half-done review keeps running.
    return () => {
      isMounted = false;
      created?.shutdown();
      setEngine((prev) => (prev === created ? null : prev));
    };
  }, [engineName, restartKey, attempt]);

  const retry = useCallback(() => {
    crashes.current = 0;
    setAttempt((n) => n + 1);
  }, []);

  return { engine, failed, retry };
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
