import {
  Box,
  ButtonBase,
  Collapse,
  Grid2 as Grid,
  Grid2Props as GridProps,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useAtom, useAtomValue } from "jotai";
import { Icon } from "@iconify/react";
import {
  boardAtom,
  currentPositionAtom,
  gameAtom,
  showEngineLinesAtom,
} from "../../states";
import { getLineEvalLabel } from "@/lib/chess";
import GameScore from "./gameScore";
import CoachBubble, { isRetryingAtom } from "./coachBubble";
import GameSummary from "./gameSummary";
import MyGameToggle from "./myGameToggle";
import ShareGame from "./shareGame";
import { useRecordCoachStats } from "../../hooks/useRecordCoachStats";
import Opening from "./opening";
import EngineLines from "./engineLines";
import GameChat from "./gameChat";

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
  const [showLines, setShowLines] = useAtom(showEngineLinesAtom);
  const position = useAtomValue(currentPositionAtom);
  const topLine = position.eval?.lines?.[0];
  const topEval =
    topLine && topLine.depth >= 6 ? getLineEvalLabel(topLine) : undefined;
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
        <MyGameToggle />
        {/* The smaller actions side by side, not stacked. */}
        <Box
          sx={{
            display: "flex",
            gap: 1,
            "& > *": { flex: 1 },
            "& .MuiButton-root": { width: "100%", py: 1 },
          }}
        >
          <GameSummary />
          <ShareGame />
        </Box>
      </Box>

      <GameChat />

      <Box>
        {/* Folded by default: most players don't need raw engine lines. The
            top evaluation still shows, for a quick look. */}
        <ButtonBase
          onClick={() => setShowLines(!showLines)}
          aria-expanded={showLines}
          aria-controls="engine-lines"
          sx={{
            width: "100%",
            justifyContent: "flex-start",
            gap: 1,
            py: 0.5,
            borderRadius: 1,
            color: "text.secondary",
          }}
        >
          <Typography
            variant="overline"
            sx={{ letterSpacing: "0.08em", lineHeight: 1 }}
          >
            Engine lines
          </Typography>
          {!showLines && topEval && !isRetrying && (
            <Typography
              fontSize="0.78rem"
              fontWeight={600}
              color="text.primary"
              sx={{ fontVariantNumeric: "tabular-nums" }}
            >
              {topEval}
            </Typography>
          )}
          <Box sx={{ flex: 1 }} />
          <Icon
            icon={showLines ? "mdi:chevron-up" : "mdi:chevron-down"}
            height={18}
          />
        </ButtonBase>
        <Collapse in={showLines} id="engine-lines">
          <Box sx={{ pt: 1 }}>
            {isRetrying ? (
              <Typography fontSize="0.85rem" color="text.secondary">
                Hidden while you look for the move.
              </Typography>
            ) : (
              <EngineLines />
            )}
          </Box>
        </Collapse>
      </Box>
    </Grid>
  );
}
