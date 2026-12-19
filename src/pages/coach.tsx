import { APP_NAME } from "@/branding";
import CoachText from "@/components/coachText";
import { PageTitle } from "@/components/pageTitle";
import { askAi, isAiConfigured, loadAiSettings } from "@/lib/ai";
import { buildWeeklyPlanPrompt, COACH_SYSTEM } from "@/lib/coach";
import {
  clearHistory,
  CoachGameRecord,
  CoachPlan,
  computeStats,
  HISTORY_EVENT,
  loadGoal,
  loadHistory,
  loadPlan,
  removeRecord,
  saveGoal,
  savePlan,
} from "@/lib/coachHistory";
import { Phase } from "@/lib/gameReport";
import { Icon } from "@iconify/react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  LinearProgress,
  Link,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { ReactNode, useEffect, useMemo, useState } from "react";

const PHASE_NAMES: Record<Phase, string> = {
  opening: "Opening",
  middlegame: "Middlegame",
  endgame: "Endgame",
};

const StatCard = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) => (
  <Paper sx={{ p: 2, flex: "1 1 150px", minWidth: 150 }} variant="outlined">
    <Typography fontSize="0.8rem" color="text.secondary">
      {label}
    </Typography>
    <Typography variant="h5">{value}</Typography>
    {hint && (
      <Typography fontSize="0.8rem" color="text.secondary">
        {hint}
      </Typography>
    )}
  </Paper>
);

export default function CoachPage() {
  const [records, setRecords] = useState<CoachGameRecord[]>([]);
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  const [goal, setGoal] = useState<string>("");
  const [rating, setRating] = useState<string>("");
  const [status, setStatus] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "error"; text: string }
    | { kind: "no-ai" }
  >({ kind: "idle" });

  useEffect(() => {
    const refresh = () => setRecords(loadHistory());
    refresh();
    setPlan(loadPlan());
    const g = loadGoal();
    if (g) setGoal(String(g));
    window.addEventListener(HISTORY_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(HISTORY_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const stats = useMemo(() => computeStats(records), [records]);

  useEffect(() => {
    if (stats?.rating && !rating) setRating(String(stats.rating));
  }, [stats?.rating, rating]);

  const sortedRecords = useMemo(
    () => [...records].sort((a, b) => b.savedAt - a.savedAt),
    [records]
  );

  const handleGoal = (v: string) => {
    setGoal(v);
    const n = Number(v);
    if (n >= 100 && n <= 3500) saveGoal(n);
  };

  const handlePlan = async () => {
    if (!stats) return;
    const settings = loadAiSettings();
    if (!isAiConfigured(settings)) {
      setStatus({ kind: "no-ai" });
      return;
    }
    setStatus({ kind: "loading" });
    try {
      const text = await askAi(settings, {
        system: COACH_SYSTEM,
        prompt: buildWeeklyPlanPrompt({
          stats,
          records,
          currentRating: Number(rating) || undefined,
          goalRating: Number(goal) || undefined,
        }),
        maxTokens: 900,
      });
      const newPlan = {
        createdAt: Date.now(),
        gamesCount: stats.games,
        text: text.trim() || "(empty answer)",
      };
      savePlan(newPlan);
      setPlan(newPlan);
      setStatus({ kind: "idle" });
    } catch (e) {
      setStatus({
        kind: "error",
        text: e instanceof Error ? e.message : String(e),
      });
    }
  };

  const handleClear = () => {
    if (
      window.confirm(
        "Delete all saved game stats and your plan from this device? This cannot be undone."
      )
    ) {
      clearHistory();
      setPlan(null);
    }
  };

  const trend =
    stats?.earlierAccuracy !== undefined
      ? stats.recentAccuracy - stats.earlierAccuracy
      : undefined;

  return (
    <Box sx={{ maxWidth: 960, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle title={`${APP_NAME} · Your Coach`} />

      <Typography variant="h4" gutterBottom>
        Your coach
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Every game you analyze is summarized here, on this device only. The more
        games you review, the better the coach knows your weaknesses. See the
        big picture on the{" "}
        <Link component={NextLink} href="/roadmap">
          500 → 2000 roadmap
        </Link>
        .
      </Typography>

      {!stats && (
        <Alert severity="info">
          No games yet. Go to{" "}
          <Link component={NextLink} href="/">
            Analysis
          </Link>
          , load one of your games (with your Chess.com or Lichess username, so
          we know which side you played) and press Analyze. It will show up
          here.
        </Alert>
      )}

      {stats && (
        <>
          <Stack direction="row" flexWrap="wrap" gap={2} sx={{ mb: 3 }}>
            <StatCard
              label="Games reviewed"
              value={stats.games}
              hint={`${stats.wins}W · ${stats.losses}L · ${stats.draws}D`}
            />
            <StatCard
              label="Average accuracy"
              value={`${stats.accuracy.toFixed(1)}%`}
              hint={
                trend !== undefined
                  ? `Last 5: ${stats.recentAccuracy.toFixed(1)}% (${trend >= 0 ? "+" : ""}${trend.toFixed(1)})`
                  : undefined
              }
            />
            <StatCard
              label="Blunders per game"
              value={stats.blundersPerGame.toFixed(1)}
              hint={`${stats.mistakesPerGame.toFixed(1)} mistakes · ${stats.inaccuraciesPerGame.toFixed(1)} inaccuracies`}
            />
            <StatCard
              label="Missed chances per game"
              value={stats.missedChancesPerGame.toFixed(1)}
              hint="Opponent erred, you didn't punish it"
            />
          </Stack>

          <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Where you lose your advantage
            </Typography>
            {(Object.keys(PHASE_NAMES) as Phase[]).map((p) => (
              <Box key={p} sx={{ mb: 1.5 }}>
                <Stack direction="row" justifyContent="space-between">
                  <Typography fontSize="0.9rem" component="div">
                    {PHASE_NAMES[p]}
                    {p === stats.weakestPhase && (
                      <Chip
                        label="weakest"
                        size="small"
                        color="warning"
                        sx={{ ml: 1, height: 20 }}
                      />
                    )}
                  </Typography>
                  <Typography fontSize="0.9rem" color="text.secondary">
                    {Math.round(stats.phaseShare[p] * 100)}%
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={stats.phaseShare[p] * 100}
                  color={p === stats.weakestPhase ? "warning" : "primary"}
                  sx={{ height: 8, borderRadius: 4 }}
                />
              </Box>
            ))}

            {stats.openings.length > 0 && (
              <>
                <Typography variant="subtitle1" sx={{ mt: 2 }} gutterBottom>
                  Your openings
                </Typography>
                <Stack direction="row" flexWrap="wrap" gap={1}>
                  {stats.openings.map((o) => (
                    <Chip
                      key={o.name}
                      variant="outlined"
                      label={`${o.name} · ${o.games} games · ${Math.round(o.score * 100)}% score`}
                    />
                  ))}
                </Stack>
              </>
            )}
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Your weekly training plan
            </Typography>
            <Stack direction="row" gap={2} flexWrap="wrap" sx={{ mb: 2 }}>
              <TextField
                label="Current rating"
                size="small"
                type="number"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                sx={{ width: 160 }}
              />
              <TextField
                label="Goal rating"
                size="small"
                type="number"
                value={goal}
                onChange={(e) => handleGoal(e.target.value)}
                placeholder="e.g. 1500"
                sx={{ width: 160 }}
              />
              <Button
                variant="contained"
                onClick={handlePlan}
                disabled={status.kind === "loading"}
                startIcon={
                  status.kind === "loading" ? (
                    <CircularProgress size={16} />
                  ) : (
                    <Icon icon="mdi:robot-outline" />
                  )
                }
              >
                {plan ? "Make a new plan" : "Make my plan"}
              </Button>
            </Stack>

            {status.kind === "no-ai" && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Connect an AI first in{" "}
                <Link component={NextLink} href="/ai-settings">
                  AI Coach Settings
                </Link>
                .
              </Alert>
            )}
            {status.kind === "error" && (
              <Alert severity="error" sx={{ mb: 2, wordBreak: "break-word" }}>
                {status.text}
              </Alert>
            )}

            {plan ? (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: "action.hover",
                  borderLeft: 3,
                  borderColor: "primary.main",
                }}
              >
                <Typography fontSize="0.8rem" color="text.secondary" mb={1}>
                  Made {new Date(plan.createdAt).toLocaleDateString()} from{" "}
                  {plan.gamesCount} games
                  {stats.games > plan.gamesCount &&
                    ` · ${stats.games - plan.gamesCount} new games since, make a new plan when you're ready`}
                </Typography>
                <Typography fontSize="0.95rem" lineHeight={1.7}>
                  <CoachText text={plan.text} />
                </Typography>
              </Box>
            ) : (
              <Typography fontSize="0.9rem" color="text.secondary">
                {stats.games < 5
                  ? `Tip: the plan gets better with at least 5 reviewed games (you have ${stats.games}).`
                  : "Press the button to get a 7-day plan built from your games."}
              </Typography>
            )}
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              mb={1}
            >
              <Typography variant="subtitle1">Reviewed games</Typography>
              <Button color="error" size="small" onClick={handleClear}>
                Delete all
              </Button>
            </Stack>
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Opponent</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell align="right">Accuracy</TableCell>
                    <TableCell align="right">Blunders</TableCell>
                    <TableCell>Opening</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedRecords.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        {r.date ?? new Date(r.savedAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        {r.student === "w" ? r.black : r.white}
                        <Typography
                          component="span"
                          fontSize="0.75rem"
                          color="text.secondary"
                        >
                          {" "}
                          (you: {r.student === "w" ? "White" : "Black"})
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ textTransform: "capitalize" }}>
                        {r.result === "unknown" ? "?" : r.result}
                      </TableCell>
                      <TableCell align="right">
                        {r.accuracy.toFixed(1)}%
                      </TableCell>
                      <TableCell align="right">{r.blunders}</TableCell>
                      <TableCell
                        sx={{
                          maxWidth: 220,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {r.opening ?? "—"}
                      </TableCell>
                      <TableCell padding="checkbox">
                        <Tooltip title="Remove from coach stats">
                          <IconButton
                            size="small"
                            aria-label="Remove game"
                            onClick={() => removeRecord(r.id)}
                          >
                            <Icon icon="mdi:delete-outline" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </Paper>
        </>
      )}
    </Box>
  );
}
