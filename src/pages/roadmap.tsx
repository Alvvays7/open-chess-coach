import { useGetStarted } from "@/hooks/useGetStarted";
import StartHere from "@/sections/loadGame/startHere";
import { APP_NAME } from "@/branding";
import { PageTitle } from "@/components/pageTitle";
import CoachAvatar from "@/components/coachAvatar";
import { asset } from "@/lib/asset";
import {
  GraduateTarget,
  ROADMAP,
  RoadmapStage,
  stageForRating,
} from "@/data/roadmap";
import {
  CoachError,
  CoachGameRecord,
  CoachStats,
  computeStats,
  HISTORY_EVENT,
  loadGoal,
  loadGoalPool,
  loadHistory,
  sortByPlayed,
} from "@/lib/coachHistory";
import { CoachMood, MistakeTag, TAG_NAMES } from "@/lib/commentary";
import { duePuzzles, puzzlesFrom } from "@/lib/practice";
import { Icon } from "@iconify/react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Checkbox,
  Chip,
  LinearProgress,
  Link,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import Image from "next/image";
import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import { currentRating, saveTypedRating, validRating } from "@/lib/coachLevel";
import {
  convertRating,
  POOL_LABELS,
  RatingPool,
  ROADMAP_POOL,
} from "@/lib/ratingScale";

const DONE_KEY = "roadmap-done";
// The goals are checked on your recent form: your last GOAL_WINDOW games by
// the date you played them, and only once there are MIN_GAMES (fewer is too
// few to tell luck from level).
const GOAL_WINDOW = 20;
const MIN_GAMES = 10;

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

type MyError = CoachError & { recordId: string; opponent: string };

const reviewLink = (e: MyError) =>
  `/?review=${encodeURIComponent(e.recordId)}&ply=${e.ply}`;

// What the coach says at the top of the roadmap.
const coachSays = (
  stage: RoadmapStage,
  knowsStage: boolean,
  stats: CoachStats | null,
  topTag?: { tag: MistakeTag; count: number },
  skillsLeft = 0,
  beyondRating?: number
): { mood: CoachMood; title: string; lines: string[]; cleared?: boolean } => {
  const n = ROADMAP.indexOf(stage) + 1;
  if (beyondRating) {
    const top = ROADMAP[ROADMAP.length - 1].to;
    return {
      mood: "excited",
      title: `You're past this roadmap: it ends at ${top}, and you're at about ${beyondRating} (Chess.com rapid).`,
      lines: [
        "Every stage is behind you, and their skills are still here to review. Your coach and practice puzzles keep working on your own games.",
        ...(topTag
          ? [
              `Your most common slip: ${TAG_NAMES[topTag.tag].toLowerCase()} (${topTag.count} time${topTag.count > 1 ? "s" : ""}).`,
            ]
          : []),
      ],
    };
  }
  if (!knowsStage) {
    return {
      mood: "happy",
      title: "Let's find where you are.",
      lines: [
        "Type your rating below, or let me review a few of your games and I'll work it out.",
      ],
    };
  }
  const lines: string[] = [];
  const mood: CoachMood = "thinking";
  const games = stats?.games ?? 0;
  if (!stats || games < MIN_GAMES) {
    lines.push(
      `Review ${MIN_GAMES - games} more of your games and I'll track your goals for this stage.`
    );
  } else {
    const next = stage.targets.find((t) => !targetMet(t, stats));
    if (next) {
      lines.push(
        `Your next goal: ${next.label.charAt(0).toLowerCase()}${next.label.slice(1)} (you're at ${formatMetric(next, stats)}).`
      );
    } else {
      const last = n === ROADMAP.length;
      return {
        mood: "excited",
        cleared: !last,
        title: last
          ? `Your games hit every goal, all the way to ${ROADMAP[ROADMAP.length - 1].to}!`
          : `You cleared stage ${n}: ${stage.title}!`,
        lines: [
          last
            ? skillsLeft
              ? `Keep reviewing your games to stay sharp, and tick off the last ${skillsLeft} skill${skillsLeft > 1 ? "s" : ""} below as you master them.`
              : "Every goal hit and every skill ticked. Keep reviewing your games to stay sharp."
            : `Your games hit every goal for this stage. Ready for stage ${n + 1}: ${ROADMAP[n].title}?`,
        ],
      };
    }
  }
  if (topTag) {
    lines.push(
      `Your most common slip: ${TAG_NAMES[topTag.tag].toLowerCase()} (${topTag.count} time${topTag.count > 1 ? "s" : ""}).`
    );
  }
  return { mood, title: `You're in stage ${n}: ${stage.title}.`, lines };
};

export default function RoadmapPage() {
  const getStarted = useGetStarted();
  // The username / recent games box, opened from the coach's bubble. It stays
  // open so a review that began there keeps going.
  const [showStart, setShowStart] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const [rating, setRating] = useState("");
  const [pool, setPool] = useState<RatingPool>(ROADMAP_POOL);
  const [goalPool, setGoalPool] = useState<RatingPool>(ROADMAP_POOL);
  // The box shows your latest game's rating (not one you typed).
  const [fromGames, setFromGames] = useState(false);
  const [goal, setGoal] = useState<number | null>(null);
  const [records, setRecords] = useState<CoachGameRecord[]>([]);
  const [expanded, setExpanded] = useState<string | false>(false);
  const [dueCount, setDueCount] = useState(0);

  useEffect(() => {
    const refresh = () => {
      const recs = loadHistory();
      setRecords(recs);
      setDueCount(duePuzzles(puzzlesFrom(recs)).length);
    };
    // Your typed rating, or your latest game's once you've played since;
    // your goal, and the site it's on (it sits next to your rating on the
    // Coach page).
    const loadSaved = () => {
      setDone(readJson<string[]>(DONE_KEY, []));
      setGoal(loadGoal());
      const now = currentRating();
      setRating(now ? String(now.rating) : "");
      if (now) setPool(now.pool);
      setFromGames(now?.source === "games");
      setGoalPool(loadGoalPool() ?? now?.pool ?? ROADMAP_POOL);
      return now;
    };
    refresh();
    const now = loadSaved();
    setExpanded(stageForRating(now?.roadmap ?? 400).id);
    // A game reviewed, a skill ticked or a rating typed in another tab.
    const fromOtherTab = () => {
      refresh();
      loadSaved();
    };
    window.addEventListener(HISTORY_EVENT, refresh);
    window.addEventListener("storage", fromOtherTab);
    return () => {
      window.removeEventListener(HISTORY_EVENT, refresh);
      window.removeEventListener("storage", fromOtherTab);
    };
  }, []);

  const stats = useMemo(() => computeStats(records), [records]);
  const goalStats = useMemo(
    () => computeStats(sortByPlayed(records).slice(-GOAL_WINDOW)),
    [records]
  );
  const puzzles = useMemo(() => puzzlesFrom(records), [records]);

  const myErrors: MyError[] = useMemo(
    () =>
      records
        .flatMap((r) =>
          (r.errors ?? []).map((e) => ({
            ...e,
            recordId: r.id,
            opponent: r.student === "w" ? r.black : r.white,
          }))
        )
        .sort((a, b) => b.winLoss - a.winLoss),
    [records]
  );

  const topTag = useMemo(() => {
    const counts = new Map<MistakeTag, number>();
    for (const e of myErrors)
      for (const t of e.tags)
        if (t in TAG_NAMES)
          counts.set(t as MistakeTag, (counts.get(t as MistakeTag) ?? 0) + 1);
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return best ? { tag: best[0], count: best[1] } : undefined;
  }, [myErrors]);

  // Only a believable rating counts (the same range that gets saved).
  const typed = Number(rating);
  const ratingNum = validRating(typed) ? typed : undefined;
  // Where you are on the Roadmap's scale (Chess.com rapid).
  const scaled =
    ratingNum !== undefined ? convertRating(ratingNum, pool) : undefined;
  const knowsStage = !!ratingNum || (stats?.games ?? 0) > 0;
  const current = stageForRating(scaled ?? stats?.roadmapRating ?? 400);
  // Rated above the last stage: every stage is passed, none is "here".
  const knownRating = scaled ?? stats?.roadmapRating;
  const beyondRating =
    knownRating && knownRating >= ROADMAP[ROADMAP.length - 1].to
      ? knownRating
      : undefined;
  // Your goal may be on another site's scale: convert it before placing it.
  const goalStage = goal
    ? stageForRating(convertRating(goal, goalPool) - 1)
    : undefined;
  const skillsLeft = current.skills.filter((s) => !done.includes(s.id)).length;
  const says = coachSays(
    current,
    knowsStage,
    goalStats,
    topTag,
    skillsLeft,
    beyondRating
  );
  const showStats = !!goalStats && goalStats.games >= MIN_GAMES;

  const handleRating = (v: string, p: RatingPool = pool) => {
    setRating(v);
    setPool(p);
    setFromGames(false);
    const n = Number(v);
    if (v.trim() && validRating(n)) {
      saveTypedRating(n, p);
      setExpanded(stageForRating(convertRating(n, p)).id);
    } else if (!v.trim()) {
      // An empty box: forget the typed rating, so your games count again.
      saveTypedRating(null, p);
      const now = currentRating();
      if (now) {
        setRating(String(now.rating));
        setPool(now.pool);
        setFromGames(true);
      }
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
      <PageTitle
        title={`${APP_NAME} · Roadmap 500 to ${ROADMAP[ROADMAP.length - 1].to}`}
        heading={`Roadmap: 500 to ${ROADMAP[ROADMAP.length - 1].to}`}
      />

      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ mb: 3 }}>
        <CoachAvatar
          mood={says.mood}
          meme={says.cleared ? "cool" : undefined}
          size={88}
        />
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
          {says.lines.map((l) => (
            <Typography key={l} color="text.secondary" fontSize="0.95rem">
              {l}
            </Typography>
          ))}

          <Stack
            direction="row"
            gap={1.25}
            alignItems="center"
            flexWrap="wrap"
            mt={1.5}
          >
            {says.cleared && (
              <Button
                variant="contained"
                size="small"
                startIcon={<Icon icon="mdi:arrow-up-bold" />}
                onClick={() => handleRating(String(current.to))}
              >
                Move up to stage {ROADMAP.indexOf(current) + 2}
              </Button>
            )}
            {puzzles.length > 0 && (
              <Button
                component={NextLink}
                href="/practice"
                variant="contained"
                size="small"
                startIcon={<Icon icon="mdi:target" />}
                disabled={dueCount === 0}
              >
                {dueCount > 0
                  ? `Practice my mistakes (${dueCount})`
                  : "All practiced for today"}
              </Button>
            )}
            {!knowsStage && !showStart && (
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                onClick={() => setShowStart(true)}
              >
                {getStarted.connected
                  ? "Review my recent games"
                  : "Add my username"}
              </Button>
            )}
            <TextField
              label="Your rating"
              type="number"
              size="small"
              value={rating}
              onChange={(e) => handleRating(e.target.value)}
              placeholder="e.g. 800"
              sx={{ width: 130 }}
            />
            <TextField
              select
              label="Rated on"
              size="small"
              value={pool}
              onChange={(e) =>
                handleRating(rating, e.target.value as RatingPool)
              }
              sx={{ width: 175 }}
            >
              {(Object.keys(POOL_LABELS) as RatingPool[]).map((p) => (
                <MenuItem key={p} value={p}>
                  {POOL_LABELS[p]}
                </MenuItem>
              ))}
            </TextField>
            {(fromGames || (scaled !== undefined && pool !== ROADMAP_POOL)) && (
              <Typography fontSize="0.8rem" color="text.secondary">
                {fromGames && "From your latest game. "}
                {scaled !== undefined &&
                  pool !== ROADMAP_POOL &&
                  `≈ ${scaled} on Chess.com rapid, the Roadmap's scale.`}
              </Typography>
            )}
            {goal && (
              <Chip
                icon={<Icon icon="mdi:flag-checkered" />}
                label={`Goal ${goal}${goalPool !== ROADMAP_POOL ? ` (${POOL_LABELS[goalPool]})` : ""}`}
                variant="outlined"
                size="small"
              />
            )}
          </Stack>
          {showStart && (
            <Box sx={{ mt: 1.5 }}>
              <StartHere />
            </Box>
          )}
        </Box>
      </Stack>

      {ROADMAP.map((stage, i) => {
        const doneCount = stage.skills.filter((s) =>
          done.includes(s.id)
        ).length;
        const isCurrent =
          knowsStage && !beyondRating && current.id === stage.id;
        const isPast =
          knowsStage && (!!beyondRating || ROADMAP.indexOf(current) > i);

        return (
          <Accordion
            key={stage.id}
            expanded={expanded === stage.id}
            onChange={(_, open) => setExpanded(open ? stage.id : false)}
            disableGutters
            slotProps={{ heading: { component: "h2" } }}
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
                  <Typography
                    variant="subtitle1"
                    component="span"
                    fontWeight={600}
                  >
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
                {/* A stage you're past (by rating) has no progress bar: an
                    empty "0 skills" bar next to "Passed" reads as a contradiction. */}
                {isPast ? (
                  <Typography
                    fontSize="0.8rem"
                    color="success.main"
                    sx={{ mt: 0.5 }}
                  >
                    Your rating is past this stage. Its skills are still here to
                    review.
                  </Typography>
                ) : (
                  <LinearProgress
                    variant="determinate"
                    value={(doneCount / stage.skills.length) * 100}
                    sx={{ mt: 1, height: 6, borderRadius: 3, maxWidth: 320 }}
                    aria-label={`${doneCount} of ${stage.skills.length} skills ticked off`}
                  />
                )}
              </Box>
            </AccordionSummary>

            <AccordionDetails>
              <Typography fontSize="0.95rem" sx={{ mb: 2 }}>
                {stage.why}
              </Typography>

              <Typography variant="subtitle2" component="h3" gutterBottom>
                {isPast
                  ? "Skills"
                  : `Skills: tick each one off when you've got it (${doneCount}/${stage.skills.length})`}
              </Typography>
              {stage.skills.map((skill) => {
                const mine = skill.tags
                  ? myErrors.filter((e) =>
                      skill.tags!.some((t) => e.tags.includes(t))
                    )
                  : [];
                return (
                  <Stack
                    key={skill.id}
                    direction="row"
                    alignItems="flex-start"
                    sx={{ mb: 1 }}
                  >
                    <Checkbox
                      size="small"
                      checked={done.includes(skill.id)}
                      onChange={() => toggle(skill.id)}
                      slotProps={{ input: { "aria-label": skill.text } }}
                      sx={{ mt: -0.5 }}
                    />
                    <Box sx={{ minWidth: 0 }}>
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

                      {mine.length > 0 && (
                        <Box sx={{ mt: 0.75 }}>
                          <Typography
                            fontSize="0.8rem"
                            color="text.secondary"
                            mb={0.5}
                          >
                            From your games ({mine.length}):
                          </Typography>
                          <Stack direction="row" gap={0.75} flexWrap="wrap">
                            {mine.slice(0, 4).map((e) => (
                              <Chip
                                key={`${e.recordId}:${e.ply}`}
                                component={NextLink}
                                href={reviewLink(e)}
                                clickable
                                size="small"
                                variant="outlined"
                                icon={
                                  e.classification ? (
                                    <Image
                                      src={asset(
                                        `icons/${e.classification}.png`
                                      )}
                                      alt=""
                                      width={14}
                                      height={14}
                                    />
                                  ) : undefined
                                }
                                label={`${e.label} vs ${e.opponent}`}
                                sx={{ maxWidth: 260 }}
                              />
                            ))}
                            {mine.length > 4 && (
                              <Typography
                                fontSize="0.8rem"
                                color="text.secondary"
                                alignSelf="center"
                              >
                                +{mine.length - 4} more
                              </Typography>
                            )}
                          </Stack>
                        </Box>
                      )}

                      {skill.resources && (
                        <Stack
                          direction="row"
                          gap={1.5}
                          flexWrap="wrap"
                          mt={0.5}
                        >
                          {skill.resources.map((r) => (
                            <Link
                              key={r.url}
                              href={r.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              fontSize="0.8rem"
                              color="text.secondary"
                            >
                              {r.label} ↗
                            </Link>
                          ))}
                        </Stack>
                      )}
                    </Box>
                  </Stack>
                );
              })}

              <Typography
                variant="subtitle2"
                component="h3"
                sx={{ mt: 2 }}
                gutterBottom
              >
                {isPast
                  ? "This stage's goals"
                  : i === ROADMAP.length - 1
                    ? "Roadmap done when"
                    : "Ready for the next stage when"}
              </Typography>
              {stage.targets.map((t) => {
                const met = showStats ? targetMet(t, goalStats!) : undefined;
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
                      {goalStats && (
                        <Typography
                          component="span"
                          color="text.secondary"
                          fontSize="0.85rem"
                        >
                          {" "}
                          ({showStats ? "you" : "you so far"}:{" "}
                          {formatMetric(t, goalStats)})
                        </Typography>
                      )}
                    </Typography>
                  </Stack>
                );
              })}
              {goalStats && (
                <Typography
                  fontSize="0.8rem"
                  color="text.secondary"
                  sx={{ mt: 0.5 }}
                >
                  {showStats
                    ? `Checked on your last ${goalStats.games} games, by the date you played them.`
                    : `Checked once you have ${MIN_GAMES} reviewed games (you have ${goalStats.games}).`}
                </Typography>
              )}
            </AccordionDetails>
          </Accordion>
        );
      })}

      <Typography fontSize="0.8rem" color="text.secondary" sx={{ mt: 3 }}>
        Ratings are Chess.com rapid ratings (Lichess ratings run higher). Each
        stage&apos;s goals are how real players rated at the top of that stage
        play on average, measured on 601 rated rapid games with the same rules
        as your reviews. Your numbers come from your own reviewed games.
      </Typography>
    </Box>
  );
}
