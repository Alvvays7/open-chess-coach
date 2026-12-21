import {
  findRecord,
  getGameId,
  HISTORY_EVENT,
  isWatched,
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

// Also says whether you're just watching this game (a famous game, a link
// someone shared) and haven't said which side you played.
export const useStudentInfo = (): { side: "w" | "b"; watching: boolean } => {
  const game = useAtomValue(gameAtom);
  const orientation = useAtomValue(boardOrientationAtom);
  const id = game.history().length ? getGameId(game) : "";

  const [atLoad, setAtLoad] = useState<"w" | "b">(orientation ? "w" : "b");
  const [known, setKnown] = useState<"w" | "b" | undefined>();
  const [watched, setWatched] = useState(false);

  useEffect(() => {
    setAtLoad(orientation ? "w" : "b");
    if (!id) {
      setKnown(undefined);
      setWatched(false);
      return;
    }
    const refresh = () => {
      setKnown(findRecord(id)?.student ?? youSideIn(game) ?? mySideIn(game));
      setWatched(isWatched(id));
    };
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
    // Only when another game is opened: later flips are just for looking.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return { side: known ?? atLoad, watching: !known && watched };
};
