// When a game was played, shown the same way everywhere: the review header,
// the Coach page and Saved games.
// Chess.com and Lichess give the UTC date and time: with both, the day is the
// player's own (a game just after midnight isn't "Yesterday"). Otherwise the
// PGN date (2026.12.18) is used as written; old games often only know the
// year (1858.??.??).

// The day a game was played, or undefined when the date isn't known.
export const gameDay = (
  d?: string,
  utcDate?: string,
  utcTime?: string
): Date | undefined => {
  const u = utcDate?.match(/^(\d{4})[.-](\d{2})[.-](\d{2})/);
  const t = utcTime?.match(/^(\d{2}):(\d{2})/);
  if (u && t) {
    const exact = new Date(Date.UTC(+u[1], +u[2] - 1, +u[3], +t[1], +t[2]));
    return new Date(exact.getFullYear(), exact.getMonth(), exact.getDate());
  }
  const m = d?.match(/^(\d{4})[.-](\d{2})[.-](\d{2})/);
  if (!m) return undefined;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(date.getTime()) ? undefined : date;
};

// "Today", "Yesterday", "Dec 18", or "Dec 18, 2024"
export const friendlyDate = (
  d?: string,
  utcDate?: string,
  utcTime?: string
) => {
  const date = gameDay(d, utcDate, utcTime);
  if (!date) return d && /^\d{4}/.test(d) ? d.slice(0, 4) : undefined;
  return friendlyDay(date);
};

// The same wording for a moment in time (e.g. when a game was added).
export const friendlyDay = (when: Date | number) => {
  const date = new Date(when);
  date.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - date.getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });
};

const tag = (pgn: string | undefined, k: string) =>
  pgn?.match(new RegExp(`\\[${k} "([^"]*)"\\]`))?.[1];

// From a stored game: its PGN headers, or a date kept beside it.
export const gameDayOf = (pgn?: string, date?: string) =>
  gameDay(tag(pgn, "Date") ?? date, tag(pgn, "UTCDate"), tag(pgn, "UTCTime"));

export const friendlyDateOf = (pgn?: string, date?: string) =>
  friendlyDate(
    tag(pgn, "Date") ?? date,
    tag(pgn, "UTCDate"),
    tag(pgn, "UTCTime")
  );
