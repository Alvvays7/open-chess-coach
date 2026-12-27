// "Is this your game?" Only games the student includes count on the Coach page.
import {
  addMyName,
  buildRecord,
  findRecord,
  getGameId,
  HISTORY_EVENT,
  includeRecord,
  removeRecord,
} from "@/lib/coachHistory";
import { isCoachGame } from "@/lib/playCoach";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useState } from "react";
import {
  boardOrientationAtom,
  gameAtom,
  gameEvalAtom,
  notCountedAtom,
} from "../states";

type Side = "w" | "b";

const playerName = (name: string | undefined, fallback: string) =>
  name && name.trim() && name !== "?" ? name : fallback;

export const useMyGame = () => {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const [side, setSide] = useState<Side | undefined>();
  const setOrientation = useSetAtom(boardOrientationAtom);
  const [notCounted, setNotCounted] = useAtom(notCountedAtom);

  const id = game.history().length ? getGameId(game) : "";

  useEffect(() => {
    if (!id) return;
    const refresh = () => setSide(findRecord(id)?.student);
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, [id]);

  if (!gameEval || !id) return undefined;

  const h = game.getHeaders();
  // A game you played here against the engine: we know which side was you.
  const youSide: Side | undefined =
    (h.White === "You") !== (h.Black === "You")
      ? h.White === "You"
        ? "w"
        : "b"
      : undefined;
  const nameOf = (s: Side) =>
    s === "w" ? playerName(h.White, "White") : playerName(h.Black, "Black");

  return {
    againstCoach: isCoachGame(game),
    // Who you're counted as, once you are.
    countedAs: !side
      ? undefined
      : youSide
        ? side === "w"
          ? "White"
          : "Black"
        : nameOf(side),
    choices: (youSide ? [youSide] : (["w", "b"] as const)).map((s) => ({
      side: s,
      label: youSide ? "Add it" : `I'm ${nameOf(s)}`,
    })),
    knownSide: !!youSide,
    noRoom: notCounted === id,
    include: (s: Side) => {
      try {
        includeRecord(buildRecord(game, gameEval, s));
        const name = s === "w" ? h.White : h.Black;
        if (name !== "You") addMyName(name);
        setNotCounted("");
      } catch (e) {
        console.error("Could not save coach stats", e);
        setNotCounted(id);
      }
      // See the game from your side, like on Chess.com and Lichess.
      setOrientation(s === "w");
    },
    remove: () => removeRecord(id),
  };
};
