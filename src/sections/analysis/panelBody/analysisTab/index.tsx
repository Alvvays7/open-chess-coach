import {
  Box,
  Grid2 as Grid,
  Grid2Props as GridProps,
  Typography,
} from "@mui/material";
import { useAtomValue } from "jotai";
import { boardAtom, gameAtom } from "../../states";
import GameScore from "./gameScore";
import MoveInfo from "./moveInfo";
import ExplainMove from "./explainMove";
import GameSummary from "./gameSummary";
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
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
        <GameScore />
        <GameSummary />
      </Box>

      {boardHistory.length > 0 && (
        <Box>
          <SectionLabel>This move</SectionLabel>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
            <MoveInfo />
            <Opening />
            <ExplainMove />
            {isGameOver && (
              <Typography fontSize="0.85rem" color="text.secondary">
                Game over
              </Typography>
            )}
          </Box>
        </Box>
      )}

      <Box>
        <SectionLabel>Engine lines</SectionLabel>
        <EngineLines />
      </Box>
    </Grid>
  );
}
