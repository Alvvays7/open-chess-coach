import { DEFAULT_ENGINE } from "@/constants";
import { Color, EngineName } from "@/types/enums";
import { CurrentPosition } from "@/types/eval";
import { Chess } from "chess.js";
import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

export const gameAtom = atom(new Chess());
export const gameDataAtom = atom<CurrentPosition>({});
export const playerColorAtom = atom<Color>(Color.White);
export const enginePlayNameAtom = atom<EngineName>(DEFAULT_ENGINE);
export const engineEloAtom = atom(1320);
export const isGameInProgressAtom = atom(false);

// Who you play: the coach, who talks you through the game, or plain Stockfish.
export type Opponent = "coach" | "stockfish";
export const opponentAtom = atomWithStorage<Opponent>(
  "play-opponent",
  "coach",
  undefined,
  { getOnInit: true }
);
// Set while the engine isn't working: starts it again.
export const engineRetryAtom = atom<{ retry: () => void } | null>(null);
