import { APP_NAME } from "@/branding";
import { PageTitle } from "@/components/pageTitle";
import { GraduateTarget, ROADMAP, stageForRating } from "@/data/roadmap";
import {
  CoachStats,
  computeStats,
  HISTORY_EVENT,
  loadGoal,
  loadHistory,
} from "@/lib/coachHistory";
import { Icon } from "@iconify/react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Checkbox,
  Chip,
  LinearProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";

const DONE_KEY = "roadmap-done";
const RATING_KEY = "roadmap-rating";
const MIN_GAMES = 3;

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const targetMet = (t: GraduateTarget, stats: CoachStats) => {
  const v = stats[t.metric];
  return t.op === "<=" ? v <= t.value : v >= t.value;
};

const formatMetric = (t: GraduateTarget, stats: CoachStats) =>
  t.metric === "accuracy"
    ? `${stats.accuracy.toFixed(1)}%`
    : stats[t.metric].toFixed(1);

export default function RoadmapPage() {
  const [done, setDone] = useState<string[]>([]);
  const [rating, setRating] = useState("");
  const [goal, setGoal] = useState<number | null>(null);
  const [stats, setStats] = useState<CoachStats | null>(null);
  const [expanded, setExpanded] = useState<string | false>(false);

  useEffect(() => {
    const refresh = () => setStats(computeStats(loadHistory()));
    refresh();
    setDone(readJson<string[]>(DONE_KEY, []));
    setGoal(loadGoal());
    const saved = readJson<number | null>(RATING_KEY, null);
    const fromGames = computeStats(loadHistory())?.rating;
    const initial = saved ?? fromGames;
    if (initial) setRating(String(initial));
    setExpanded(stageForRating(initial ?? 400).id);
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, []);

  const ratingNum = Number(rating) || undefined;
  const current = useMemo(
    () => (ratingNum ? stageForRating(ratingNum) : undefined),
    [ratingNum]
  );
  const goalStage = goal ? stageForRating(goal - 1) : undefined;

  const handleRating = (v: string) => {
    setRating(v);
    const n = Number(v);
    if (n >= 100 && n <= 3500) {
      window.localStorage.setItem(RATING_KEY, JSON.stringify(n));
      setExpanded(stageForRating(n).id);
    }
  };

  const toggle = (id: string) => {
    setDone((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      window.localStorage.setItem(DONE_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <Box sx={{ maxWidth: 860, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle title={`${APP_NAME} · Roadmap 500 to 2000`} />

      <Typography variant="h4" gutterBottom>
        Roadmap: 500 → 2000
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        A free path from beginner to strong club player. Work through your
        stage, tick skills off as they become automatic, and move on when your
        reviewed games hit the targets, not by the calendar.
      </Typography>

      <Stack
        direction="row"
        gap={2}
        alignItems="center"
        flexWrap="wrap"
        sx={{ mb: 3 }}
      >
        <TextField
          label="Your rating"
          type="number"
          size="small"
          value={rating}
          onChange={(e) => handleRating(e.target.value)}
          placeholder="e.g. 800"
          sx={{ width: 150 }}
        />
        {current && (
          <Typography>
            You are in stage{" "}
            <b>
              {ROADMAP.indexOf(current) + 1}: {current.title}
            </b>
          </Typography>
        )}
        {goal && (
          <Chip
            icon={<Icon icon="mdi:flag-checkered" />}
            label={`Goal ${goal}`}
            variant="outlined"
          />
        )}
      </Stack>

      {(!stats || stats.games < MIN_GAMES) && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Review at least {MIN_GAMES} of your games in{" "}
          <Link component={NextLink} href="/">
            Analysis
          </Link>{" "}
          to see your progress toward each stage&apos;s targets
          {stats ? ` (you have ${stats.games})` : ""}.
        </Alert>
      )}

      {ROADMAP.map((stage, i) => {
        const doneCount = stage.skills.filter((s) =>
          done.includes(s.id)
        ).length;
        const isCurrent = current?.id === stage.id;
        const isPast = !!ratingNum && ratingNum >= stage.to;
        const showStats = stats && stats.games >= MIN_GAMES;

        return (
          <Accordion
            key={stage.id}
            expanded={expanded === stage.id}
            onChange={(_, open) => setExpanded(open ? stage.id : false)}
            disableGutters
            sx={{
              mb: 1.5,
              borderLeft: 4,
              borderColor: isCurrent
                ? "primary.main"
                : isPast
                  ? "success.main"
                  : "divider",
              "&:before": { display: "none" },
            }}
          >
            <AccordionSummary expandIcon={<Icon icon="mdi:chevron-down" />}>
              <Box sx={{ flex: 1, pr: 2 }}>
                <Stack
                  direction="row"
                  alignItems="center"
                  gap={1}
                  flexWrap="wrap"
                >
                  <Typography variant="subtitle1" fontWeight={600}>
                    {i + 1}. {stage.title}
                  </Typography>
                  <Typography color="text.secondary" fontSize="0.9rem">
                    {stage.from}–{stage.to}
                  </Typography>
                  {isCurrent && (
                    <Chip label="You are here" color="primary" size="small" />
                  )}
                  {isPast && (
                    <Chip label="Passed" color="success" size="small" />
                  )}
                  {goalStage?.id === stage.id && (
                    <Chip
                      label="Your goal"
                      size="small"
                      variant="outlined"
                      icon={<Icon icon="mdi:flag-checkered" />}
                    />
                  )}
                </Stack>
                <Typography fontSize="0.9rem" color="text.secondary">
                  {stage.focus}
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={(doneCount / stage.skills.length) * 100}
                  sx={{ mt: 1, height: 6, borderRadius: 3, maxWidth: 320 }}
                  aria-label={`${doneCount} of ${stage.skills.length} skills done`}
                />
              </Box>
            </AccordionSummary>

            <AccordionDetails>
              <Typography fontSize="0.95rem" sx={{ mb: 2 }}>
                {stage.why}
              </Typography>

              <Typography variant="subtitle2" gutterBottom>
                Skills ({doneCount}/{stage.skills.length})
              </Typography>
              {stage.skills.map((skill) => (
                <Stack
                  key={skill.id}
                  direction="row"
                  alignItems="flex-start"
                  sx={{ mb: 0.5 }}
                >
                  <Checkbox
                    size="small"
                    checked={done.includes(skill.id)}
                    onChange={() => toggle(skill.id)}
                    slotProps={{ input: { "aria-label": skill.text } }}
                    sx={{ mt: -0.5 }}
                  />
                  <Box>
                    <Typography
                      fontSize="0.95rem"
                      sx={{
                        textDecoration: done.includes(skill.id)
                          ? "line-through"
                          : undefined,
                        color: done.includes(skill.id)
                          ? "text.secondary"
                          : undefined,
                      }}
                    >
                      {skill.text}
                    </Typography>
                    {skill.resources && (
                      <Stack direction="row" gap={1.5} flexWrap="wrap">
                        {skill.resources.map((r) => (
                          <Link
                            key={r.url}
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            fontSize="0.85rem"
                          >
                            {r.label} ↗
                          </Link>
                        ))}
                      </Stack>
                    )}
                  </Box>
                </Stack>
              ))}

              <Typography variant="subtitle2" sx={{ mt: 2 }} gutterBottom>
                Ready for the next stage when
              </Typography>
              {stage.targets.map((t) => {
                const met = showStats ? targetMet(t, stats) : undefined;
                return (
                  <Stack
                    key={t.label}
                    direction="row"
                    alignItems="center"
                    gap={1}
                    sx={{ mb: 0.5 }}
                  >
                    <Icon
                      icon={
                        met === undefined
                          ? "mdi:circle-outline"
                          : met
                            ? "mdi:check-circle"
                            : "mdi:close-circle-outline"
                      }
                      color={
                        met === undefined ? "gray" : met ? "#66bb6a" : "#ffa726"
                      }
                    />
                    <Typography fontSize="0.95rem">
                      {t.label}
                      {showStats && (
                        <Typography
                          component="span"
                          color="text.secondary"
                          fontSize="0.85rem"
                        >
                          {" "}
                          (you: {formatMetric(t, stats)})
                        </Typography>
                      )}
                    </Typography>
                  </Stack>
                );
              })}

              {isCurrent && (
                <Typography fontSize="0.9rem" sx={{ mt: 2 }}>
                  Want a day-by-day plan for this stage?{" "}
                  <Link component={NextLink} href="/coach">
                    Open your coach
                  </Link>
                  .
                </Typography>
              )}
            </AccordionDetails>
          </Accordion>
        );
      })}

      <Typography fontSize="0.8rem" color="text.secondary" sx={{ mt: 3 }}>
        Ratings are typical online blitz/rapid ratings. Targets are rough guides
        measured on the games you review here.
      </Typography>
    </Box>
  );
}
