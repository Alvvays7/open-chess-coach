// How a saved game reads in the list, and the orders you can put the list in.
import { mySideOf, resultFor, youSideOf } from "@/lib/coachHistory";
import { friendlyDateOf, gameDayOf } from "@/lib/gameDate";
import { Game, Player } from "@/types/game";

const RESULT_WORDS: Record<string, string> = {
  "1-0": "White won",
  "0-1": "Black won",
  "1/2-1/2": "Draw",
};

const nameOf = (p: Player | undefined, fallback: string) =>
  p?.name && p.name !== "?" ? p.name : fallback;

export const playersOf = (g: Game) =>
  `${nameOf(g.white, "White")} vs ${nameOf(g.black, "Black")}`;

// Your own games are "vs Hal", with how it went for you. Other people's games
// name both players and say who won.
export const describeSaved = (g: Game) => {
  const side =
    mySideOf(g.white?.name, g.black?.name) ??
    youSideOf(g.white?.name, g.black?.name);
  const opponent = side === "w" ? g.black : g.white;
  return {
    title: side
      ? `vs ${nameOf(opponent, side === "w" ? "Black" : "White")}`
      : playersOf(g),
    rating: side ? opponent?.rating : undefined,
    result: side && resultFor(g.result, side),
    details: [
      !side && RESULT_WORDS[g.result ?? ""],
      friendlyDateOf(g.pgn, g.date),
    ]
      .filter(Boolean)
      .join(" · "),
  };
};

export const SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  players: "By player",
  unreviewed: "Not reviewed first",
};
export type Sort = keyof typeof SORTS;

// Games of the same day (or without a date) stay newest saved first.
export const sortSaved = (games: Game[], by: Sort): Game[] => {
  const day = (g: Game) => gameDayOf(g.pgn, g.date)?.getTime() ?? 0;
  const newest = [...games].sort((a, b) => day(b) - day(a) || b.id - a.id);
  if (by === "oldest") return newest.reverse();
  if (by === "players")
    return newest.sort((a, b) =>
      describeSaved(a)
        .title.replace(/^vs /, "")
        .localeCompare(describeSaved(b).title.replace(/^vs /, ""))
    );
  if (by === "unreviewed")
    return newest.sort((a, b) => Number(!!a.eval) - Number(!!b.eval));
  return newest;
};
