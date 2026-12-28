// What the coach says when you come back: hello, and the one thing that's most
// worth doing next. Everything comes from what's saved on this device.
import { resultFor } from "@/lib/coachHistory";
import { friendlyDay } from "@/lib/gameDate";
import { MyAccounts, MyGame } from "@/lib/myAccounts";

export type Next =
  | { kind: "review"; game: MyGame; text: string; button: string }
  | {
      kind: "play" | "practice";
      href: string;
      text: string;
      button: string;
    };

const FRESH = 14 * 24 * 60 * 60 * 1000;

export const hello = (name?: string, now = new Date()): string => {
  if (!name) return "Welcome back!";
  const hour = now.getHours();
  const words =
    hour < 5
      ? "Hello"
      : hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening";
  return `${words}, ${name}.`;
};

const aboutGame = (g: MyGame): string => {
  const opponent = (g.mySide === "w" ? g.black : g.white).name;
  const did = {
    win: "beat",
    loss: "lost to",
    draw: "drew with",
    unknown: "played",
  }[resultFor(g.result, g.mySide) ?? "unknown"];
  const day = g.timestamp ? friendlyDay(g.timestamp) : "";
  const when = /^(Today|Yesterday)$/.test(day)
    ? ` ${day.toLowerCase()}`
    : day && ` on ${day}`;
  return `You ${did} ${opponent}${when}. Want to look at it together?`;
};

export const nextThing = ({
  pending = [],
  coachGame,
  puzzles = 0,
  now = Date.now(),
}: {
  pending?: MyGame[]; // not reviewed yet, newest first
  coachGame?: { yourTurn: boolean }; // one you didn't finish
  puzzles?: number; // ready to do now
  now?: number;
}): Next => {
  const newest = pending[0];
  const review: Next | undefined = newest && {
    kind: "review",
    game: newest,
    text: aboutGame(newest),
    button: "Review the game",
  };
  if (review && now - (newest.timestamp ?? 0) < FRESH) return review;
  if (coachGame)
    return {
      kind: "play",
      href: "/play",
      text: `Our game isn't finished yet.${coachGame.yourTurn ? " It's your move." : ""}`,
      button: "Continue the game",
    };
  if (puzzles)
    return {
      kind: "practice",
      href: "/practice",
      text:
        puzzles === 1
          ? "One of your mistakes is ready as a puzzle. Want to try it?"
          : "Some of your mistakes are ready as puzzles. Shall we fix a few?",
      button: "Practice",
    };
  return (
    review ?? {
      kind: "play",
      href: "/play",
      text: "Good to see you. Fancy a game?",
      button: "Play a game",
    }
  );
};

// ---- your newest games, kept so he knows them before they've loaded -------------

const KEY = "recent-games";
const KEEP = 10;
const owner = ({ chesscom, lichess }: MyAccounts) =>
  JSON.stringify([chesscom ?? "", lichess ?? ""]).toLowerCase();

export const loadRecentGames = (accounts: MyAccounts): MyGame[] => {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    return kept?.owner === owner(accounts) && Array.isArray(kept.games)
      ? kept.games
      : [];
  } catch {
    return [];
  }
};

export const saveRecentGames = (accounts: MyAccounts, games: MyGame[]) => {
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ owner: owner(accounts), games: games.slice(0, KEEP) })
    );
  } catch {
    window.localStorage.removeItem(KEY); // no room: he can do without
  }
};
