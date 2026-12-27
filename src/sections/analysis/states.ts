import { DEFAULT_ENGINE } from "@/constants";
import { getRecommendedWorkersNb } from "@/lib/engine/worker";
import { EngineName } from "@/types/enums";
import { CurrentPosition, GameEval, SavedEvals } from "@/types/eval";
import { Chess } from "chess.js";
import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { Arrow } from "react-chessboard/dist/chessboard/types";

export const gameEvalAtom = atom<GameEval | undefined>(undefined);
export const gameAtom = atom(new Chess());
export const boardAtom = atom(new Chess());
export const currentPositionAtom = atom<CurrentPosition>({});

export const boardOrientationAtom = atom(true);
export const showBestMoveArrowAtom = atom(true);
export const showPlayerMoveIconAtom = atom(true);
// Arrows the coach draws while it plays a line out on the board.
export const coachArrowsAtom = atom<Arrow[]>([]);

// Engine settings are read from storage the first time they're used, so a
// review that starts as the page opens already uses your saved choices.
const saved = { getOnInit: true };
export const engineNameAtom = atomWithStorage<EngineName>(
  "engine-name",
  DEFAULT_ENGINE,
  undefined,
  saved
);
// "-v2": the default depth went from 14 to 18; don't keep the old saved default.
export const engineDepthAtom = atomWithStorage(
  "engine-depth-v2",
  18,
  undefined,
  saved
);
export const engineMultiPvAtom = atomWithStorage(
  "engine-multi-pv",
  3,
  undefined,
  saved
);
export const engineWorkersNbAtom = atomWithStorage(
  "engineWorkersNb",
  getRecommendedWorkersNb()
);
export const evaluationProgressAtom = atom(0);
// The review stopped halfway because the engine crashed.
export const reviewFailedAtom = atom(false);
// The game you're in that this browser had no room to count.
export const notCountedAtom = atom("");
// The engine can't be loaded, so there's nothing to review with yet.
export const engineFailedAtom = atom(false);
// The tab open under the coach's words; the choice is remembered.
export type ReviewTab = "moves" | "graph" | "ask" | "engine";
export const reviewTabAtom = atomWithStorage<ReviewTab>("review-tab", "moves");
// The one dialog open over the review, if any.
export const reviewDialogAtom = atom<
  "summary" | "share" | "settings" | "load" | null
>(null);

export const savedEvalsAtom = atom<SavedEvals>({});
