import {
  findRecord,
  getGameId,
  HISTORY_EVENT,
  mySideIn,
  youSideIn,
} from "@/lib/coachHistory";
import { useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import { boardOrientationAtom, gameAtom } from "../states";

// Which side "you" are in this game, for the coach, summary and share card.
// 1. the side you said you played ("I'm …"), 2. a player name you use,
// 3. the side the board faced when the game was opened.
// Flipping the board afterwards, just to look, doesn't change who "you" are.
export const useStudentSide = (): "w" | "b" => useStudentInfo().side;

// Also says whether we don't know which side you played (a pasted game, a
// famous game, a link someone shared): then the summary talks about White and
// Black instead of "you", until you say which side was yours.
export const useStudentInfo = (): { side: "w" | "b"; watching: boolean } => {
  const game = useAtomValue(gameAtom);
  const orientation = useAtomValue(boardOrientationAtom);
  const id = game.history().length ? getGameId(game) : "";

  const [atLoad, setAtLoad] = useState<"w" | "b">(orientation ? "w" : "b");
  const [known, setKnown] = useState<"w" | "b" | undefined>();

  useEffect(() => {
    setAtLoad(orientation ? "w" : "b");
    if (!id) {
      setKnown(undefined);
      return;
    }
    const refresh = () =>
      setKnown(findRecord(id)?.student ?? youSideIn(game) ?? mySideIn(game));
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
    // Only when another game is opened: later flips are just for looking.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return { side: known ?? atLoad, watching: !known };
};
