// A 7-day plan an AI writes from your games, for your rating and your goal.
import Card from "@/components/card";
import CoachText from "@/components/coachText";
import PoolSelect from "@/components/poolSelect";
import { askAi, isAiConfigured, loadAiSettings } from "@/lib/ai";
import { buildWeeklyPlanPrompt, COACH_SYSTEM } from "@/lib/coach";
import {
  CoachGameRecord,
  CoachPlan,
  CoachStats,
  loadPlan,
  savePlan,
} from "@/lib/coachHistory";
import { plural } from "@/lib/nextStep";
import { POOL_LABELS } from "@/lib/ratingScale";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Level } from "./useCoach";

interface Props {
  records: CoachGameRecord[];
  stats: CoachStats;
  level: Level;
}

export default function WeeklyPlan({ records, stats, level }: Props) {
  const { rating, convertedFrom, goal, pool } = level;
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  // The plan is written by an AI: say so before the button, not after.
  const [aiReady, setAiReady] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setPlan(loadPlan());
    setAiReady(isAiConfigured(loadAiSettings()));
  }, []);

  const makePlan = async () => {
    const settings = loadAiSettings();
    if (!isAiConfigured(settings)) return setAiReady(false);
    setError("");
    setLoading(true);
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
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  };

  const newGames = plan ? stats.games - plan.gamesCount : 0;

  return (
    <Card title="Your weekly training plan">
      <Typography fontSize="0.95rem" mb={2}>
        A 7-day plan built from your games, written by an AI.
        {!aiReady && " Set one up first: there are free ones."}
        {stats.games < 5 &&
          ` It gets better from 5 reviewed games (you have ${stats.games}).`}
      </Typography>
      <Stack direction="row" gap={2} flexWrap="wrap">
        <TextField
          label="Current rating"
          size="small"
          type="number"
          value={rating}
          onChange={(e) => level.typeRating(e.target.value)}
          helperText={
            convertedFrom &&
            `Your ${POOL_LABELS[convertedFrom.pool]} ${convertedFrom.rating}, converted`
          }
          sx={{ width: 130 }}
        />
        <TextField
          label="Goal rating"
          size="small"
          type="number"
          value={goal}
          onChange={(e) => level.typeGoal(e.target.value)}
          placeholder="e.g. 1500"
          sx={{ width: 130 }}
        />
        <PoolSelect value={pool} onChange={(p) => level.typeGoal(goal, p)} />
        {aiReady ? (
          <Button
            variant="outlined"
            color="inherit"
            onClick={makePlan}
            disabled={loading}
            startIcon={loading && <CircularProgress size={16} />}
          >
            {plan ? "Make a new plan" : "Make my plan"}
          </Button>
        ) : (
          <Button
            variant="outlined"
            color="inherit"
            component={NextLink}
            href="/ai-settings"
          >
            Set up AI
          </Button>
        )}
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mt: 2, wordBreak: "break-word" }}>
          {error}
        </Alert>
      )}

      {plan && (
        <Box sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: "action.hover" }}>
          <Typography fontSize="0.8rem" color="text.secondary" mb={1}>
            Made {new Date(plan.createdAt).toLocaleDateString()} from{" "}
            {plural(plan.gamesCount, "game")}
            {newGames > 0 &&
              ` · ${plural(newGames, "new game")} since, make a new plan when you're ready`}
          </Typography>
          <Typography fontSize="0.95rem" lineHeight={1.7} component="div">
            <CoachText text={plan.text} />
          </Typography>
        </Box>
      )}
    </Card>
  );
}
