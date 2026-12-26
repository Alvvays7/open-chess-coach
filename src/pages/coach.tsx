import { useGetStarted } from "@/hooks/useGetStarted";
import { clearsUnusedData } from "@/lib/browserLimits";
import { friendlyDateOf, friendlyDay } from "@/lib/gameDate";
import { APP_NAME } from "@/branding";
import CoachText from "@/components/coachText";
import CoachAvatar from "@/components/coachAvatar";
import ProgressCharts from "@/components/progressCharts";
import PatternsCard from "@/components/patternsCard";
import CoachChat from "@/components/coachChat";
import { loadAnyEval } from "@/lib/evalCache";
import { CoachMood } from "@/lib/commentary";
import { PageTitle, VISUALLY_HIDDEN } from "@/components/pageTitle";
import BackupCard from "@/components/backupCard";
import StartHere from "@/sections/loadGame/startHere";
import { CurrentRating, currentRating } from "@/lib/coachLevel";
import {
  convertRating,
  POOL_LABELS,
  RatingPool,
  ROADMAP_POOL,
} from "@/lib/ratingScale";
import {
  downloadBackup,
  shouldRemindBackup,
  snoozeBackupReminder,
} from "@/lib/backup";
import { askAi, isAiConfigured, loadAiSettings } from "@/lib/ai";
import { buildWeeklyPlanPrompt, COACH_SYSTEM } from "@/lib/coach";
import { SPEED_NAMES, summarizeTime, timeFindings } from "@/lib/clock";
import {
  clearHistory,
  CoachGameRecord,
  CoachPlan,
  computeStats,
  CoachStats,
  fillMissingDepths,
  forgetMyNames,
  HISTORY_EVENT,
  loadGoal,
  loadGoalPool,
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
  MenuItem,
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
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";

const PHASE_NAMES: Record<Phase, string> = {
  opening: "Opening",
  middlegame: "Middlegame",
  endgame: "Endgame",
};

const PHASE_TIPS: Record<Phase, string> = {
  opening:
    "Let's fix that first: learn the first 8-10 moves of the openings you play, and get your pieces out and your king castled before you attack.",
  middlegame:
    "Before every move, ask what your opponent's last move threatens, and check every capture and check, for both sides.",
  endgame:
    "Good news: endgames are the easiest part to learn. A few basic king-and-pawn ideas will win you a lot of points.",
};

// What the coach says at the top of the page, built from the saved games.
const coachSays = (
  stats: CoachStats | null,
  startHint: string
): { mood: CoachMood; title: string; text: string } => {
  if (!stats) {
    return {
      mood: "happy",
      title: "Hi! I'm your coach.",
      text: `${startHint} Then I'll show you where you lose points and how to fix it.`,
    };
  }
  const pct = Math.round(stats.phaseShare[stats.weakestPhase] * 100);
  const phase = PHASE_NAMES[stats.weakestPhase].toLowerCase();
  // One or two games say little: describe them, don't diagnose yet.
  if (stats.games < 3) {
    const blunders = Math.round(stats.blundersPerGame * stats.games);
    const more = 3 - stats.games;
    return {
      mood: "happy",
      title: "Here's a first look.",
      text: `From ${stats.games === 1 ? "1 game" : "2 games"}: ${Math.round(stats.accuracy)}% accuracy and ${blunders === 0 ? "no blunders" : blunders === 1 ? "1 blunder" : `${blunders} blunders`}. You gave away the most ground in the ${phase}. Review ${more} more game${more > 1 ? "s" : ""} and I'll tell you what to work on first.`,
    };
  }
  const few =
    stats.games < 5
      ? ` That's from ${stats.games} game${stats.games > 1 ? "s" : ""}, so review a few more and I'll be more sure.`
      : "";
  return {
    mood: "thinking",
    title: `You give away the most ground in the ${phase} (${pct}%).`,
    text: PHASE_TIPS[stats.weakestPhase] + few,
  };
};

export default function CoachPage() {
  const getStarted = useGetStarted();
  // Keeps the start box while a review that began there is still going.
  const [started, setStarted] = useState(false);
  const router = useRouter();
  const [records, setRecords] = useState<CoachGameRecord[]>([]);
  // The plan is written by an AI: say so before the button, not after.
  const [aiReady, setAiReady] = useState(true);
  useEffect(() => {
    setAiReady(isAiConfigured(loadAiSettings()));
  }, []);
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  const [goal, setGoal] = useState<string>("");
  // The rating the app knows (your latest game's, or the one you typed on
  // the Roadmap), until you type your own in the box.
  const [known, setKnown] = useState<CurrentRating | null>(null);
  const typedOwn = useRef(false);
  const [typedRating, setTypedRating] = useState<string>("");
  // The site and speed both ratings are on (the goal's).
  const [pool, setPool] = useState<RatingPool>(ROADMAP_POOL);
  // Shown on the goal's site, so the two boxes compare like for like.
  const rating = known
    ? String(
        known.pool === pool
          ? known.rating
          : convertRating(known.rating, known.pool, pool)
      )
    : typedRating;
  const [status, setStatus] = useState<
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "error"; text: string }
    | { kind: "no-ai" }
  >({ kind: "idle" });

  useEffect(() => {
    const refresh = () => {
      setRecords(loadHistory());
      if (!typedOwn.current) setKnown(currentRating() ?? null);
    };
    refresh();
    setPlan(loadPlan());
    const g = loadGoal();
    if (g) setGoal(String(g));
    setPool(loadGoalPool() ?? currentRating()?.pool ?? ROADMAP_POOL);
    window.addEventListener(HISTORY_EVENT, refresh);
    window.addEventListener("storage", refresh);
    // Older games learn how deep their mistakes were, from their saved
    // analysis (this refreshes the page through HISTORY_EVENT).
    void fillMissingDepths(loadAnyEval);
    return () => {
      window.removeEventListener(HISTORY_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const stats = useMemo(() => computeStats(records), [records]);
  const clock = useMemo(
    () =>
      summarizeTime(records).map((summary) => ({
        summary,
        findings: timeFindings(summary),
      })),
    [records]
  );
  const clockGames = clock.reduce((n, c) => n + c.summary.games, 0);

  const sortedRecords = useMemo(
    () => [...records].sort((a, b) => b.savedAt - a.savedAt),
    [records]
  );

  const handleGoal = (v: string, p: RatingPool = pool) => {
    setGoal(v);
    setPool(p);
    const n = Number(v);
    if (n >= 100 && n <= 3500) saveGoal(n, p);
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
          ratingSite: POOL_LABELS[pool],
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
        "Delete all your reviewed games from your coach, with your plan and the names you told me are yours? Your games on the Saved page stay. This can't be undone."
      )
    ) {
      clearHistory();
      forgetMyNames();
      setPlan(null);
    }
  };

  const says = coachSays(stats, getStarted.hint);
  const [remindBackup, setRemindBackup] = useState(false);
  useEffect(
    () => setRemindBackup(shouldRemindBackup(records.length)),
    [records.length]
  );

  return (
    <Box sx={{ maxWidth: 960, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle title={`${APP_NAME} · Your Coach`} heading="Your coach" />

      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ mb: 3 }}>
        <CoachAvatar mood={says.mood} size={88} />
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            p: 2,
            borderRadius: "16px",
            borderTopLeftRadius: "4px",
            bgcolor: "action.hover",
            border: 1,
            borderColor: "divider",
          }}
        >
          <Typography fontWeight={600} fontSize="1.05rem" mb={0.5}>
            {says.title}
          </Typography>
          <Typography color="text.secondary" fontSize="0.95rem">
            {says.text}
          </Typography>
          {(!stats || started) && (
            <Box sx={{ mt: 1.5 }}>
              <StartHere onStart={() => setStarted(true)} />
            </Box>
          )}
          <Typography color="text.secondary" fontSize="0.8rem" mt={1.25}>
            Only your own games count: ones played under your usernames, or ones
            you add from a review. Everything stays on this device. See the big
            picture on the{" "}
            <Link component={NextLink} href="/roadmap" color="inherit">
              500 → 2200 roadmap
            </Link>
            .
          </Typography>
        </Box>
      </Stack>

      {remindBackup && (
        <Alert
          severity="info"
          sx={{ mb: 3 }}
          action={
            <Stack direction="row" spacing={0.5}>
              <Button
                color="inherit"
                size="small"
                onClick={async () => {
                  await downloadBackup();
                  setRemindBackup(false);
                }}
              >
                Download backup
              </Button>
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  snoozeBackupReminder();
                  setRemindBackup(false);
                }}
              >
                Not now
              </Button>
            </Stack>
          }
        >
          Your {records.length} reviewed games and your progress are saved only
          in this browser.{" "}
          {clearsUnusedData()
            ? "This browser deletes a site's saved data if you don't open the site for about a week, so a backup keeps them safe."
            : "A backup keeps them safe."}
        </Alert>
      )}

      {stats && (
        <>
          <PatternsCard records={records} />

          <CoachChat
            records={records}
            stats={stats}
            rating={Number(rating) || undefined}
            goal={Number(goal) || undefined}
            ratingSite={POOL_LABELS[pool]}
          />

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
                        variant="outlined"
                        sx={{ ml: 1, height: 20 }}
                      />
                    )}
                  </Typography>
                  <Typography fontSize="0.9rem" color="text.secondary">
                    {Math.round(stats.phaseShare[p] * 100)}%
                  </Typography>
                </Stack>
                <LinearProgress
                  aria-hidden // the percentage above says the same
                  variant="determinate"
                  value={stats.phaseShare[p] * 100}
                  color={p === stats.weakestPhase ? "warning" : "primary"}
                  sx={{ height: 8, borderRadius: 4 }}
                />
              </Box>
            ))}

            {stats.openings.length > 0 && (
              <>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="baseline"
                  sx={{ mt: 2, mb: 1 }}
                >
                  <Typography variant="subtitle1">Your openings</Typography>
                  <Link
                    component={NextLink}
                    href="/openings"
                    color="inherit"
                    fontSize="0.85rem"
                  >
                    Where you go wrong →
                  </Link>
                </Stack>
                <Stack direction="row" flexWrap="wrap" gap={1}>
                  {stats.openings.map((o) => (
                    <Chip
                      key={o.name}
                      variant="outlined"
                      label={`${o.name} · ${o.games} game${o.games === 1 ? "" : "s"} · ${Math.round(o.score * 100)}% score`}
                    />
                  ))}
                </Stack>
              </>
            )}
          </Paper>

          {clockGames > 0 && (
            <Paper
              variant="outlined"
              sx={{ p: 2, mb: 3 }}
              component="section"
              aria-labelledby="clock-title"
            >
              <Typography variant="subtitle1" gutterBottom id="clock-title">
                How you use your clock
              </Typography>
              <Stack spacing={1.5}>
                {clock.map(({ summary: s, findings }) => (
                  <Box key={s.speed}>
                    <Typography
                      fontSize="0.8rem"
                      fontWeight={600}
                      color="text.secondary"
                      textTransform="uppercase"
                      letterSpacing="0.04em"
                      mb={0.5}
                    >
                      {SPEED_NAMES[s.speed]} · {s.games} game
                      {s.games === 1 ? "" : "s"}
                    </Typography>
                    {findings.length ? (
                      <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2.5 }}>
                        {findings.map((f) => (
                          <Typography
                            component="li"
                            fontSize="0.95rem"
                            key={f.kind}
                          >
                            {f.text}
                          </Typography>
                        ))}
                      </Stack>
                    ) : (
                      <Typography fontSize="0.95rem">
                        {s.games < 3
                          ? `After 3 ${SPEED_NAMES[s.speed].toLowerCase()} games, I'll tell you whether rushing or time trouble causes your mistakes.`
                          : "Not enough mistakes yet to see a pattern."}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
              <Typography fontSize="0.8rem" color="text.secondary" mt={1.25}>
                From {clockGames} of your games with clock times. Games from
                Chess.com and Lichess have them; pasted games often don&apos;t.
              </Typography>
            </Paper>
          )}

          <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Your progress
            </Typography>
            <ProgressCharts records={records} />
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
                onChange={(e) => {
                  typedOwn.current = true;
                  setKnown(null);
                  setTypedRating(e.target.value);
                }}
                helperText={
                  known && known.pool !== pool
                    ? `Your ${POOL_LABELS[known.pool]} ${known.rating}, converted`
                    : undefined
                }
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
              <TextField
                select
                label="Rated on"
                size="small"
                value={pool}
                onChange={(e) => handleGoal(goal, e.target.value as RatingPool)}
                sx={{ width: 175 }}
              >
                {(Object.keys(POOL_LABELS) as RatingPool[]).map((p) => (
                  <MenuItem key={p} value={p}>
                    {POOL_LABELS[p]}
                  </MenuItem>
                ))}
              </TextField>
              {aiReady ? (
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
              ) : (
                <Button
                  variant="outlined"
                  component={NextLink}
                  href="/ai-settings"
                  startIcon={<Icon icon="mdi:robot-outline" />}
                >
                  Set up AI
                </Button>
              )}
            </Stack>

            {(!aiReady || status.kind === "no-ai") && (
              <Alert severity="info" sx={{ mb: 2 }}>
                An AI writes this plan from your games. Connect one in{" "}
                <Link component={NextLink} href="/ai-settings">
                  AI settings
                </Link>{" "}
                first: free options exist. Everything else on this page works
                without one.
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
              <Table
                size="small"
                sx={{
                  "& th, & td": { px: { xs: 1, sm: 2 } },
                  "& td": { overflowWrap: { xs: "anywhere", sm: "normal" } },
                  "& td.MuiTableCell-paddingCheckbox": {
                    pl: { xs: 0, sm: 2 },
                    pr: { xs: 0.5, sm: 1.5 },
                  },
                }}
              >
                <TableHead>
                  <TableRow>
                    {/* On phones: opponent, result, accuracy; the rest is
                        tucked under the opponent's name. */}
                    <TableCell
                      sx={{ display: { xs: "none", sm: "table-cell" } }}
                    >
                      Date
                    </TableCell>
                    <TableCell>Opponent</TableCell>
                    <TableCell
                      sx={{ display: { xs: "none", sm: "table-cell" } }}
                    >
                      Result
                    </TableCell>
                    <TableCell align="right">Accuracy</TableCell>
                    <TableCell
                      align="right"
                      sx={{ display: { xs: "none", sm: "table-cell" } }}
                    >
                      Blunders
                    </TableCell>
                    <TableCell
                      sx={{ display: { xs: "none", sm: "table-cell" } }}
                    >
                      Opening
                    </TableCell>
                    <TableCell>
                      <span style={VISUALLY_HIDDEN}>Remove</span>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedRecords.map((r) => (
                    <TableRow
                      key={r.id}
                      hover={!!r.pgn}
                      onClick={
                        r.pgn
                          ? () =>
                              router.push(
                                `/?review=${encodeURIComponent(r.id)}`
                              )
                          : undefined
                      }
                      sx={{ cursor: r.pgn ? "pointer" : undefined }}
                    >
                      <TableCell
                        sx={{ display: { xs: "none", sm: "table-cell" } }}
                      >
                        {friendlyDateOf(r.pgn, r.date) ??
                          friendlyDay(r.savedAt)}
                      </TableCell>
                      <TableCell>
                        {r.pgn ? (
                          <Link
                            component={NextLink}
                            href={`/?review=${encodeURIComponent(r.id)}`}
                            color="inherit"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {r.student === "w" ? r.black : r.white}
                          </Link>
                        ) : r.student === "w" ? (
                          r.black
                        ) : (
                          r.white
                        )}
                        <Typography
                          component="span"
                          fontSize="0.75rem"
                          color="text.secondary"
                        >
                          {" "}
                          (you: {r.student === "w" ? "White" : "Black"})
                        </Typography>
                        <Typography
                          fontSize="0.72rem"
                          color="text.secondary"
                          noWrap
                          sx={{
                            display: { xs: "block", sm: "none" },
                            maxWidth: 140,
                          }}
                        >
                          {r.result === "unknown"
                            ? ""
                            : `${r.result[0].toUpperCase()}${r.result.slice(1)} · `}
                          {friendlyDateOf(r.pgn, r.date) ??
                            friendlyDay(r.savedAt)}
                          {r.opening ? ` · ${r.opening}` : ""}
                        </Typography>
                      </TableCell>
                      <TableCell
                        sx={{
                          textTransform: "capitalize",
                          display: { xs: "none", sm: "table-cell" },
                        }}
                      >
                        {r.result === "unknown" ? "?" : r.result}
                      </TableCell>
                      <TableCell align="right">
                        {r.accuracy.toFixed(1)}%
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ display: { xs: "none", sm: "table-cell" } }}
                      >
                        {r.blunders}
                      </TableCell>
                      <TableCell
                        sx={{
                          display: { xs: "none", sm: "table-cell" },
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
                            onClick={(e) => {
                              e.stopPropagation();
                              removeRecord(r.id);
                            }}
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

      <Box sx={{ mt: 3 }}>
        <BackupCard restoreOnlyIfEmpty refresh={records.length} />
      </Box>
    </Box>
  );
}
