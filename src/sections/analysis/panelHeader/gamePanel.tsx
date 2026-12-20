import { Grid2 as Grid, Typography } from "@mui/material";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useAtomValue } from "jotai";
import { gameAtom } from "../states";

// Lichess and Chess.com put the game's address in the Site tag: show the
// site's name instead of a long link.
const siteName = (site?: string) => {
  if (!site || !/^https?:\/\//i.test(site)) return site;
  try {
    const host = new URL(site).hostname.replace(/^www\./, "");
    if (host.endsWith("lichess.org")) return "Lichess";
    if (host.endsWith("chess.com")) return "Chess.com";
    return host;
  } catch {
    return undefined;
  }
};

// "Today", "Yesterday", "Dec 18", or "Dec 18, 2024" from a PGN date
// (2026.12.18). Old games often only know the year (1858.??.??).
// Chess.com and Lichess also give the UTC date and time: with both, the day
// is the player's own (a game just after midnight isn't "Yesterday").
const friendlyDate = (d?: string, utcDate?: string, utcTime?: string) => {
  const u = utcDate?.match(/^(\d{4})[.-](\d{2})[.-](\d{2})/);
  const t = utcTime?.match(/^(\d{2}):(\d{2})/);
  let date: Date;
  if (u && t) {
    const exact = new Date(Date.UTC(+u[1], +u[2] - 1, +u[3], +t[1], +t[2]));
    date = new Date(exact.getFullYear(), exact.getMonth(), exact.getDate());
  } else {
    const m = d?.match(/^(\d{4})[.-](\d{2})[.-](\d{2})/);
    if (!m) return d?.slice(0, 4);
    date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const year = String(date.getFullYear());
  if (isNaN(date.getTime())) return d?.slice(0, 4) ?? year;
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

export default function GamePanel() {
  const { gameFromUrl } = useGameDatabase();
  const game = useAtomValue(gameAtom);
  const gameHeaders = game.getHeaders();

  const hasGameInfo =
    gameFromUrl !== undefined ||
    (!!gameHeaders.White && gameHeaders.White !== "?");

  if (!hasGameInfo) return null;

  const termination =
    gameFromUrl?.termination || gameHeaders.Termination || "?";
  const result =
    termination.split(" ").length > 2
      ? termination
      : gameFromUrl?.result || gameHeaders.Result || "?";

  // One quiet line: players, then date/site/result when known.
  const white = gameHeaders.White || "White";
  const black = gameHeaders.Black || "Black";
  const clean = (v?: string | null) =>
    v && !/^\?+$/.test(v.replace(/[.?]/g, "?")) ? v : undefined;
  const when = friendlyDate(
    clean(gameFromUrl?.date || gameHeaders.Date),
    gameHeaders.UTCDate,
    gameHeaders.UTCTime
  );
  const site = siteName(clean(gameFromUrl?.site || gameHeaders.Site));
  const shownResult = result === "*" ? "unfinished" : clean(result);
  const details = [when, site, shownResult].filter(Boolean).join(" · ");

  return (
    <Grid container direction="column" alignItems="center" size={12}>
      <Typography
        fontWeight={600}
        fontSize="1rem"
        textAlign="center"
        sx={{ textWrap: "balance" }}
      >
        {white}{" "}
        <Typography component="span" color="text.secondary" fontWeight={400}>
          vs
        </Typography>{" "}
        {black}
      </Typography>
      {details && (
        <Typography fontSize="0.85rem" color="text.secondary">
          {details}
        </Typography>
      )}
    </Grid>
  );
}
