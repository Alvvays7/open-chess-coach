import {
  Box,
  Grid2 as Grid,
  Grid2Props as GridProps,
  useTheme,
} from "@mui/material";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useAtomValue } from "jotai";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DotProps } from "recharts";
import {
  boardAtom,
  currentPositionAtom,
  gameAtom,
  gameEvalAtom,
} from "../../states";
import { useCallback, useMemo } from "react";
import type { ReactElement } from "react";
import CustomTooltip from "./tooltip";
import { ChartItemData } from "./types";
import { PositionEval } from "@/types/eval";
import { CLASSIFICATION_COLORS } from "@/constants";
import CustomDot from "./dot";
import { MoveClassification } from "@/types/enums";
import { useChessActions } from "@/hooks/useChessActions";
import { getPositionWinPercentage } from "@/lib/engine/helpers/winPercentage";

export default function GraphTab(props: GridProps) {
  const gameEval = useAtomValue(gameEvalAtom);
  const isDark = useTheme().palette.mode === "dark";
  const reducedMotion = useReducedMotion();
  const currentPosition = useAtomValue(currentPositionAtom);
  const { goToMove } = useChessActions(boardAtom);
  const game = useAtomValue(gameAtom);

  const chartData: ChartItemData[] = useMemo(
    () => gameEval?.positions.map(formatEvalToChartData) ?? [],
    [gameEval]
  );

  const boardMoveColor = currentPosition.eval?.moveClassification
    ? CLASSIFICATION_COLORS[currentPosition.eval.moveClassification]
    : "grey";

  // Dots only on the moves that matter: brilliant and only-good moves,
  // mistakes and blunders.
  const renderDot = useCallback(
    (
      props: DotProps & { payload?: ChartItemData }
    ): ReactElement<SVGElement> => {
      const moveClass = props.payload?.moveClassification;
      return moveClass && DOT_CLASSES.includes(moveClass) ? (
        <CustomDot {...props} key={props.key} payload={props.payload} />
      ) : (
        <svg key={props.key} />
      );
    },
    []
  );

  if (!gameEval) return null;

  return (
    <Grid
      container
      justifyContent="center"
      alignItems="center"
      minHeight="min(10rem, 8vh)"
      height={{ xs: "8rem", md: "none" }}
      maxHeight="10rem"
      {...props}
      sx={props.hidden ? { display: "none" } : props.sx}
      size={12}
    >
      <Box
        height="100%"
        width={{ xs: "100%", md: "90%" }}
        sx={{
          // Black's share on top, White's below, as on the board's eval bar.
          backgroundColor: isDark ? "#2E2D2A" : "#403F3B",
          border: 1,
          borderColor: "divider",
          borderRadius: "10px",
          overflow: "hidden",
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            width={500}
            height={400}
            data={chartData}
            margin={{ top: 0, left: 0, right: 0, bottom: 0 }}
            onClick={(e) => {
              const payload = e?.activePayload?.[0]?.payload as
                | ChartItemData
                | undefined;
              if (!payload) return;

              goToMove(payload.moveNb, game);
            }}
            style={{ cursor: "pointer" }}
          >
            <XAxis dataKey="moveNb" hide stroke="red" />
            <YAxis domain={[0, 100]} hide />
            <Tooltip
              content={<CustomTooltip />}
              isAnimationActive={false}
              cursor={{
                stroke: "grey",
                strokeWidth: 2,
                strokeOpacity: 0.3,
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="none"
              fill={isDark ? "#BDBAB2" : "#F4F3EF"}
              fillOpacity={1}
              dot={renderDot}
              activeDot={<CustomDot />}
              // Draws in from the left once, when the review is ready.
              isAnimationActive={!reducedMotion}
              animationDuration={700}
              animationEasing="ease-out"
            />
            <ReferenceLine
              y={50}
              stroke="grey"
              strokeWidth={2}
              strokeOpacity={0.4}
            />
            <ReferenceLine
              x={currentPosition.currentMoveIdx}
              stroke={boardMoveColor}
              strokeWidth={4}
              strokeOpacity={0.6}
            />
          </AreaChart>
        </ResponsiveContainer>
      </Box>
    </Grid>
  );
}

// Each position as White's chance of winning, 0 to 100, like Lichess and
// Chess.com graphs: a pawn matters when it's level, little when it's +8.
const formatEvalToChartData = (
  position: PositionEval,
  index: number
): ChartItemData => {
  const line = position.lines[0];
  return {
    moveNb: index,
    value: getPositionWinPercentage(position),
    cp: line.cp,
    mate: line.mate,
    moveClassification: position.moveClassification,
  };
};

const DOT_CLASSES = [
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];
