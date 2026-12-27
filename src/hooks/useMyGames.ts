// Your recent games from Chess.com and Lichess. Every list of them shares this
// query, so they load once.
import { HISTORY_EVENT } from "@/lib/coachHistory";
import {
  ACCOUNTS_EVENT,
  fetchMyGames,
  hasAccounts,
  loadAccounts,
  MyAccounts,
  MyGamesError,
} from "@/lib/myAccounts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

const notFound = (e: unknown) =>
  e instanceof MyGamesError && e.kind === "not-found";

export const useMyGames = () => {
  // null until localStorage is read
  const [saved, setSaved] = useState<MyAccounts | null>(null);
  // Goes up each time a game is counted in your coach.
  const [historyTick, setHistoryTick] = useState(0);

  useEffect(() => {
    const refresh = () => setSaved(loadAccounts());
    refresh();
    const tick = () => setHistoryTick((t) => t + 1);
    window.addEventListener(ACCOUNTS_EVENT, refresh);
    window.addEventListener(HISTORY_EVENT, tick);
    return () => {
      window.removeEventListener(ACCOUNTS_EVENT, refresh);
      window.removeEventListener(HISTORY_EVENT, tick);
    };
  }, []);

  const accounts = saved ?? {};
  const connected = hasAccounts(accounts);
  const query = useQuery({
    queryKey: ["my-games", accounts],
    queryFn: () => fetchMyGames(accounts),
    enabled: connected,
    staleTime: 2 * 60 * 1000,
    // A wrong username won't fix itself; a dropped connection might.
    retry: (n, e) => !notFound(e) && n < 1,
  });

  // What went wrong, and whether changing the username would fix it.
  const problems: { text: string; fix: boolean }[] = [];
  if (query.isError)
    problems.push(
      query.data && !notFound(query.error)
        ? {
            text: "Couldn't refresh just now, so these are your games from before. Check your connection and try again.",
            fix: false,
          }
        : { text: query.error.message, fix: notFound(query.error) }
    );
  else if (query.data?.unreachable.length)
    problems.push({
      text: `Couldn't reach ${query.data.unreachable.join(" or ")} just now, so those games are missing. Try again in a moment.`,
      fix: false,
    });
  if (query.data?.failed.length)
    problems.push({
      text: `Couldn't find ${query.data.failed.join(" or ")}. Check the spelling.`,
      fix: true,
    });

  return {
    accounts,
    loaded: !!saved,
    connected,
    names: [
      accounts.chesscom && `${accounts.chesscom} on Chess.com`,
      accounts.lichess && `${accounts.lichess} on Lichess`,
    ]
      .filter(Boolean)
      .join(" and "),
    games: query.data?.games,
    problems,
    loading: query.isLoading,
    refreshing: query.isFetching,
    refresh: () => void query.refetch(),
    historyTick,
  };
};

export type MyGamesState = ReturnType<typeof useMyGames>;
