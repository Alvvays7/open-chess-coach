// Your progress over your last 20 counted games: accuracy, and mistakes per
// game. One series per chart, so no legend; hover any game for details.
import { CoachGameRecord, sortByPlayed } from "@/lib/coachHistory";
import { Box, Stack, Typography, useTheme } from "@mui/material";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  TooltipProps,
  XAxis,
  YAxis,
} from "recharts";

interface Point {
  n: number;
  label: string; // "vs Bob · 12/20"
  accuracy: number;
  errors: number; // blunders + mistakes
  blunders: number;
}

const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

function GameTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Point;
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        border: 1,
        borderColor: "divider",
        borderRadius: "8px",
        px: 1.25,
        py: 0.75,
        boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
      }}
    >
      <Typography fontSize="0.8rem" fontWeight={600}>
        Game {p.n}: {p.label}
      </Typography>
      <Typography fontSize="0.78rem" color="text.secondary">
        {p.accuracy.toFixed(1)}% accuracy · {p.blunders} blunder
        {p.blunders === 1 ? "" : "s"}, {p.errors - p.blunders} mistake
        {p.errors - p.blunders === 1 ? "" : "s"}
      </Typography>
    </Box>
  );
}

function ChartCard({
  title,
  headline,
  sub,
  children,
}: {
  title: string;
  headline: string;
  sub?: string;
  children: React.ReactElement;
}) {
  return (
    <Box
      sx={{
        flex: "1 1 280px",
        minWidth: 0,
        p: 2,
        borderRadius: "12px",
        border: 1,
        borderColor: "divider",
      }}
    >
      <Typography fontSize="0.85rem" color="text.secondary">
        {title}
      </Typography>
      <Typography fontSize="1.4rem" fontWeight={650} lineHeight={1.3}>
        {headline}
      </Typography>
      {sub && (
        <Typography fontSize="0.78rem" color="text.secondary">
          {sub}
        </Typography>
      )}
      <Box sx={{ height: 150, mt: 1 }}>
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </Box>
    </Box>
  );
}

export default function ProgressCharts({
  records,
}: {
  records: CoachGameRecord[];
}) {
  const theme = useTheme();
  const ink = theme.palette.text.primary;
  const muted = theme.palette.text.secondary;
  const grid = theme.palette.divider;

  // In the order you played them, not the order you reviewed them.
  const data: Point[] = sortByPlayed(records)
    .slice(-20)
    .map((r, i) => ({
      n: i + 1,
      label: `vs ${r.student === "w" ? r.black : r.white}${r.date ? ` · ${r.date}` : ""}`,
      accuracy: Math.round(r.accuracy * 10) / 10,
      errors: r.blunders + r.mistakes,
      blunders: r.blunders,
    }));

  if (data.length < 2) {
    return (
      <Typography fontSize="0.9rem" color="text.secondary">
        Your progress chart appears after 2 counted games.
      </Typography>
    );
  }

  const recent = data.slice(-5);
  const before = data.slice(0, -5);
  const accNow = avg(recent.map((d) => d.accuracy));
  const errNow = avg(recent.map((d) => d.errors));
  const accDiff = before.length
    ? accNow - avg(before.map((d) => d.accuracy))
    : undefined;
  const errDiff = before.length
    ? errNow - avg(before.map((d) => d.errors))
    : undefined;
  const fmt = (v: number, unit = "") =>
    `${v >= 0 ? "up" : "down"} ${Math.abs(v).toFixed(1)}${unit}`;

  // Even steps up to 100: every 10 points, or 20 when the range is wide.
  const lowest = Math.min(...data.map((d) => d.accuracy));
  const accFloor = Math.max(0, Math.floor((lowest - 5) / 10) * 10);
  const accStep = 100 - accFloor > 50 ? 20 : 10;
  const accMin = Math.max(
    0,
    100 - Math.ceil((100 - accFloor) / accStep) * accStep
  );
  const accTicks: number[] = [];
  for (let v = accMin; v <= 100; v += accStep) accTicks.push(v);

  const axis = {
    tick: { fill: muted, fontSize: 11 },
    tickLine: false,
    axisLine: { stroke: grid },
  };

  return (
    <Stack direction="row" gap={2} flexWrap="wrap">
      <ChartCard
        title="Accuracy, last 5 games"
        headline={`${accNow.toFixed(1)}%`}
        sub={
          accDiff !== undefined
            ? `${fmt(accDiff, " pts")} from your earlier games`
            : undefined
        }
      >
        <LineChart
          data={data}
          margin={{ top: 6, right: 8, bottom: 0, left: -18 }}
        >
          <CartesianGrid stroke={grid} strokeDasharray="0" vertical={false} />
          <XAxis dataKey="n" {...axis} />
          <YAxis
            domain={[accMin, 100]}
            ticks={accTicks}
            interval={0}
            allowDecimals={false}
            {...axis}
          />
          <Tooltip
            content={<GameTooltip />}
            cursor={{ stroke: muted, strokeWidth: 1 }}
          />
          <Line
            type="monotone"
            dataKey="accuracy"
            stroke={ink}
            strokeWidth={2}
            dot={{
              r: 4,
              fill: ink,
              stroke: theme.palette.background.paper,
              strokeWidth: 2,
            }}
            activeDot={{
              r: 6,
              stroke: theme.palette.background.paper,
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartCard>

      <ChartCard
        title="Mistakes + blunders per game, last 5"
        headline={errNow.toFixed(1)}
        sub={
          errDiff !== undefined
            ? `${fmt(errDiff)} from your earlier games`
            : undefined
        }
      >
        <BarChart
          data={data}
          margin={{ top: 6, right: 8, bottom: 0, left: -18 }}
          barCategoryGap={2}
        >
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="n" {...axis} />
          <YAxis allowDecimals={false} {...axis} />
          <Tooltip
            content={<GameTooltip />}
            cursor={{ fill: theme.palette.action.hover }}
          />
          <Bar
            dataKey="errors"
            fill={ink}
            radius={[4, 4, 0, 0]}
            maxBarSize={18}
            // A clean game still shows: a thin, light stub instead of nothing.
            minPointSize={3}
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell
                key={d.n}
                fill={d.errors ? ink : muted}
                fillOpacity={d.errors ? 1 : 0.45}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartCard>
    </Stack>
  );
}
