import {
  Box,
  Grid2 as Grid,
  Grid2Props as GridProps,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useAtomValue } from "jotai";
import { boardAtom, gameAtom } from "../../states";
import GameScore from "./gameScore";
import CoachBubble, { isRetryingAtom } from "./coachBubble";
import GameSummary from "./gameSummary";
import MyGameToggle from "./myGameToggle";
import ShareGame from "./shareGame";
import { useRecordCoachStats } from "../../hooks/useRecordCoachStats";
import Opening from "./opening";
import EngineLines from "./engineLines";

export const SectionLabel = ({ children }: { children: string }) => (
  <Typography
    variant="overline"
    color="text.secondary"
    sx={{ letterSpacing: "0.08em", lineHeight: 1, display: "block", mb: 1 }}
  >
    {children}
  </Typography>
);

export default function AnalysisTab(props: GridProps) {
  useRecordCoachStats();
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const isRetrying = useAtomValue(isRetryingAtom);
  // On narrow screens the coach sits under the board instead (see pages/index).
  const isLg = useMediaQuery(useTheme().breakpoints.up("md"));

  const boardHistory = board.history();
  const gameHistory = game.history();

  const isGameOver =
    boardHistory.length > 0 &&
    (board.isCheckmate() ||
      board.isDraw() ||
      boardHistory.join() === gameHistory.join());

  return (
    <Grid
      container
      size={12}
      direction="column"
      flexWrap="nowrap"
      gap={2.5}
      paddingX={{ xs: 0.5, sm: 1 }}
      {...props}
      sx={props.hidden ? { display: "none" } : props.sx}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        {isLg && <CoachBubble />}
        {boardHistory.length > 0 && <Opening />}
        {isGameOver && (
          <Typography fontSize="0.85rem" color="text.secondary">
            Game over
          </Typography>
        )}
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
        <GameScore />
        <GameSummary />
        <MyGameToggle />
        <ShareGame />
      </Box>

      <Box>
        <SectionLabel>Engine lines</SectionLabel>
        {isRetrying ? (
          <Typography fontSize="0.85rem" color="text.secondary">
            Hidden while you look for the move.
          </Typography>
        ) : (
          <EngineLines />
        )}
      </Box>
    </Grid>
  );
}
