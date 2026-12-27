import { APP_NAME } from "@/branding";
import Board from "@/sections/analysis/board";
import ReviewPanel from "@/sections/analysis/reviewPanel";
import { boardAtom, gameAtom } from "@/sections/analysis/states";
import { Grid2 as Grid, useMediaQuery, useTheme } from "@mui/material";
import { useAtomValue } from "jotai";
import { PageTitle } from "@/components/pageTitle";
import Hero from "@/sections/home/hero";
import { useRouter } from "next/router";
import { useOpenReviewLink } from "@/sections/analysis/hooks/useOpenReviewLink";
import { useGameInUrl } from "@/sections/analysis/hooks/useGameInUrl";
import { useOpenShareLink } from "@/sections/analysis/hooks/useOpenShareLink";

export default function GameAnalysis() {
  // Side by side from 900px (md); stacked below.
  const isWide = useMediaQuery(useTheme().breakpoints.up("md"));
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);

  const router = useRouter();
  useOpenReviewLink();
  useOpenShareLink();
  useGameInUrl();
  const isEmpty =
    game.history().length === 0 &&
    board.history().length === 0 &&
    !router.query.gameId &&
    !router.query.lichessGameId &&
    !router.query.review &&
    !router.query.pgn &&
    !router.query.game;

  if (isEmpty) {
    return (
      <>
        <PageTitle title={`${APP_NAME} · Free chess game review`} />
        <Hero />
      </>
    );
  }

  return (
    <Grid
      container
      columnGap={4}
      rowGap={1}
      justifyContent="center"
      alignItems="start"
      wrap={isWide ? "nowrap" : "wrap"}
      mt={{ xs: -1.5, md: 0 }}
    >
      <PageTitle title={`${APP_NAME} · Game Analysis`} heading="Game review" />
      <Board />
      <ReviewPanel />
    </Grid>
  );
}
