// The student's Chess.com / Lichess usernames. With them we fetch their recent
// games, and every game they played counts as theirs on the Coach page.
import { getChessComUserRecentGames } from "@/lib/chessCom";
import { getLichessUserRecentGames } from "@/lib/lichess";
import { addMyName } from "@/lib/coachHistory";
import { LoadedGame } from "@/types/game";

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

// Recent games from both sites, newest first. A site that fails is skipped
// unless both fail.
export const fetchMyGames = async (a: MyAccounts): Promise<MyGame[]> => {
  const jobs: Promise<MyGame[]>[] = [];
  if (a.chesscom) {
    const u = a.chesscom;
    jobs.push(
      getChessComUserRecentGames(encodeURIComponent(u.toLowerCase())).then(
        (gs) =>
          gs.map((g) => ({ ...g, source: "chesscom", mySide: sideOf(g, u) }))
      )
    );
  }
  if (a.lichess) {
    const u = a.lichess;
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
  if (!ok.length && results.length) {
    throw new Error(
      "Couldn't load your games. Check the username and your connection."
    );
  }
  return ok
    .flatMap((r) => r.value)
    .sort((x, y) => (y.timestamp ?? 0) - (x.timestamp ?? 0));
};
