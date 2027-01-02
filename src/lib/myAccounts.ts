// The student's Chess.com / Lichess usernames. With them we fetch their recent
// games, and every game they played counts as theirs on the Coach page.
import {
  getChessComLastPlayed,
  getChessComUserRecentGames,
} from "@/lib/chessCom";
import { getLichessUserRecentGames } from "@/lib/lichess";
import { addMyName } from "@/lib/coachHistory";
import { LoadedGame } from "@/types/game";
import { UserNotFoundError } from "@/lib/helpers";

export interface MyAccounts {
  chesscom?: string;
  lichess?: string;
}

export interface MyGame extends LoadedGame {
  source: "chesscom" | "lichess";
  mySide: "w" | "b";
}

const KEY = "my-accounts";
export const ACCOUNTS_EVENT = "my-accounts-changed";

export const loadAccounts = (): MyAccounts => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};

export const saveAccounts = (a: MyAccounts) => {
  const clean: MyAccounts = {
    chesscom: a.chesscom?.trim() || undefined,
    lichess: a.lichess?.trim() || undefined,
  };
  window.localStorage.setItem(KEY, JSON.stringify(clean));
  addMyName(clean.chesscom);
  addMyName(clean.lichess);
  window.dispatchEvent(new Event(ACCOUNTS_EVENT));
};

export const hasAccounts = (a: MyAccounts) => !!(a.chesscom || a.lichess);

const sideOf = (g: LoadedGame, username: string): "w" | "b" =>
  g.black.name.toLowerCase() === username.toLowerCase() ? "b" : "w";

export interface MyGamesResult {
  games: MyGame[];
  // accounts the site says don't exist, e.g. '"zz123" on Chess.com'
  failed: string[];
  // sites that couldn't be reached (offline, site down), e.g. 'Lichess'
  unreachable: string[];
  // you finished a game that Chess.com's list doesn't show yet
  onItsWay: boolean;
}

const DAY = 24 * 60 * 60 * 1000;

// Your stats and your games can differ by a few seconds for the same game.
const SAME_GAME = 30 * 1000;

// Is there a game from the last day that's newer than every game in the list?
const isOneOnItsWay = async (username: string, games: LoadedGame[]) => {
  const played = await getChessComLastPlayed(username);
  const newest = Math.max(0, ...games.map((g) => g.timestamp ?? 0));
  return Date.now() - played < DAY && played - newest > SAME_GAME;
};

// Thrown when no site gave any games. "not-found": fix the username;
// "offline": the sites couldn't be reached, so trying again may work.
export class MyGamesError extends Error {
  constructor(
    message: string,
    public kind: "not-found" | "offline"
  ) {
    super(message);
  }
}

// Recent games from both sites, newest first. A site that fails is listed in
// `failed`; if every site fails, it throws.
export const fetchMyGames = async (a: MyAccounts): Promise<MyGamesResult> => {
  const jobs: Promise<MyGame[]>[] = [];
  const labels: string[] = [];
  const sites: string[] = [];
  let onItsWay = false;
  if (a.chesscom) {
    const u = a.chesscom;
    labels.push(`"${u}" on Chess.com`);
    sites.push("Chess.com");
    jobs.push(
      getChessComUserRecentGames(u).then(async (gs) => {
        onItsWay = await isOneOnItsWay(u, gs);
        return gs.map((g) => ({
          ...g,
          source: "chesscom" as const,
          mySide: sideOf(g, u),
        }));
      })
    );
  }
  if (a.lichess) {
    const u = a.lichess;
    labels.push(`"${u}" on Lichess`);
    sites.push("Lichess");
    jobs.push(
      getLichessUserRecentGames(encodeURIComponent(u)).then((gs) =>
        gs.map((g) => ({ ...g, source: "lichess", mySide: sideOf(g, u) }))
      )
    );
  }
  const results = await Promise.allSettled(jobs);
  const ok = results.filter(
    (r): r is PromiseFulfilledResult<MyGame[]> => r.status === "fulfilled"
  );
  const notFound = (r: PromiseSettledResult<MyGame[]>) =>
    r.status === "rejected" && r.reason instanceof UserNotFoundError;
  const failed = labels.filter((_, i) => notFound(results[i]));
  const unreachable = sites.filter(
    (_, i) => results[i].status === "rejected" && !notFound(results[i])
  );
  if (!ok.length && results.length) {
    if (failed.length)
      throw new MyGamesError(
        `Couldn't find ${failed.join(" or ")}. Check the spelling.`,
        "not-found"
      );
    throw new MyGamesError(
      `Couldn't reach ${unreachable.join(" or ")}. Check your connection and try again.`,
      "offline"
    );
  }
  return {
    games: ok
      .flatMap((r) => r.value)
      .sort((x, y) => (y.timestamp ?? 0) - (x.timestamp ?? 0)),
    failed,
    unreachable,
    onItsWay,
  };
};
