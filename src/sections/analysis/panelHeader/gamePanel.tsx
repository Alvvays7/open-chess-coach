import { Grid2 as Grid, Typography } from "@mui/material";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useAtomValue } from "jotai";
import { gameAtom } from "../states";
import { friendlyDate } from "@/lib/gameDate";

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
