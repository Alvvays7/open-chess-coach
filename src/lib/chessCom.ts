import { ChessComGame } from "@/types/chessCom";
import { getPaddedNumber, UserNotFoundError } from "./helpers";
import { LoadedGame } from "@/types/game";

const WANTED = 50;
// At most this many months with games are read: enough for someone who plays
// a few games a month, without a long wait.
const MAX_MONTHS = 12;

// Your most recent games, however long ago you played them. Chess.com keeps
// one archive per month you played in; they're read newest first, one at a
// time (Chess.com may refuse requests sent in parallel).
export const getChessComUserRecentGames = async (
  username: string,
  signal?: AbortSignal
): Promise<LoadedGame[]> => {
  const name = encodeURIComponent(username.trim().toLowerCase());
  const res = await fetch(
    `https://api.chess.com/pub/player/${name}/games/archives`,
    { method: "GET", signal }
  );
  if (res.status === 404)
    throw new UserNotFoundError(`No Chess.com user "${username.trim()}"`);
  if (res.status >= 400) throw new Error("Error fetching games from Chess.com");
  const archives = ((await res.json())?.archives ?? []).filter(
    (u: unknown): u is string =>
      typeof u === "string" && u.startsWith("https://api.chess.com/pub/player/")
  );

  const games: ChessComGame[] = [];
  for (const url of archives.slice(-MAX_MONTHS).reverse()) {
    const monthRes = await fetch(url, { method: "GET", signal });
    if (monthRes.status >= 400) {
      // Keep what we have; with nothing yet, say so.
      if (games.length) break;
      throw new Error("Error fetching games from Chess.com");
    }
    const month: ChessComGame[] = (await monthRes.json())?.games ?? [];
    // Variants (Chess960, Crazyhouse, …) have other rules: the engine and
    // the coach only know standard chess.
    games.push(
      ...month.filter(
        (g) => g.pgn && g.end_time && (g.rules ?? "chess") === "chess"
      )
    );
    if (games.length >= WANTED) break;
  }

  return games
    .sort((a, b) => b.end_time - a.end_time)
    .slice(0, WANTED)
    .map(formatChessComGame);
};

// When you last finished a rated game (ms), or 0 if that can't be read.
// Chess.com can hand out an old copy of your games for a while after you play;
// your stats are usually newer, so they tell us a game is still on its way.
export const getChessComLastPlayed = async (
  username: string
): Promise<number> => {
  try {
    const name = encodeURIComponent(username.trim().toLowerCase());
    const res = await fetch(`https://api.chess.com/pub/player/${name}/stats`, {
      signal: AbortSignal.timeout(4000),
    });
    if (res.status >= 400) return 0;
    const stats = await res.json();
    const dates = ["chess_rapid", "chess_blitz", "chess_bullet"].map((k) =>
      Number(stats?.[k]?.last?.date)
    );
    return Math.max(0, ...dates.filter(Number.isFinite)) * 1000;
  } catch {
    return 0;
  }
};

export const getChessComUserAvatar = async (
  username: string
): Promise<string | null> => {
  const usernameParam = encodeURIComponent(username.trim().toLowerCase());

  const res = await fetch(`https://api.chess.com/pub/player/${usernameParam}`);
  const data = await res.json();
  const avatarUrl = data?.avatar;

  return typeof avatarUrl === "string" ? avatarUrl : null;
};

const formatChessComGame = (data: ChessComGame): LoadedGame => {
  const result = data.pgn.match(/\[Result "(.*?)"]/)?.[1];
  const movesNb = data.pgn.match(/\d+?\. /g)?.length;

  return {
    id: data.uuid || data.url?.split("/").pop() || data.id,
    pgn: data.pgn || "",
    white: {
      name: data.white?.username || "White",
      rating: data.white?.rating || 0,
      title: data.white?.title,
    },
    black: {
      name: data.black?.username || "Black",
      rating: data.black?.rating || 0,
      title: data.black?.title,
    },
    result,
    timeControl: getGameTimeControl(data),
    date: data.end_time
      ? new Date(data.end_time * 1000).toLocaleDateString()
      : new Date().toLocaleDateString(),
    movesNb: movesNb ? movesNb * 2 : undefined,
    url: data.url,
    timestamp: data.end_time ? data.end_time * 1000 : undefined,
  };
};

export const getGameTimeControl = (
  game: Pick<ChessComGame, "time_control">
): string | undefined => {
  const rawTimeControl = game.time_control;
  if (!rawTimeControl) return undefined;

  // Daily games: "1/86400", a move a day.
  if (rawTimeControl.includes("/")) return "Daily";
  const [firstPart, secondPart] = rawTimeControl.split("+");
  if (!firstPart || !Number.isFinite(Number(firstPart))) return undefined;

  const timeControl = Number(firstPart);
  const increment = secondPart ? `+${secondPart}` : "";
  if (timeControl < 60) return `${timeControl}s${increment}`;

  if (timeControl < 3600) {
    const minutes = Math.floor(timeControl / 60);
    const seconds = timeControl % 60;

    return seconds
      ? `${minutes}m${getPaddedNumber(seconds)}s${increment}`
      : `${minutes}m${increment}`;
  }

  const hours = Math.floor(timeControl / 3600);
  const minutes = Math.floor((timeControl % 3600) / 60);
  return minutes
    ? `${hours}h${getPaddedNumber(minutes)}m${increment}`
    : `${hours}h${increment}`;
};
