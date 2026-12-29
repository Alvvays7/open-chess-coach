import Card from "@/components/card";
import { CoachStats } from "@/lib/coachHistory";
import { Phase } from "@/lib/gameReport";
import { Box, LinearProgress, Stack, Typography } from "@mui/material";

const PHASES: Record<Phase, string> = {
  opening: "Opening",
  middlegame: "Middlegame",
  endgame: "Endgame",
};

export default function PhasesCard({ stats }: { stats: CoachStats }) {
  return (
    <Card title="Where you lose your advantage">
      <Stack spacing={1.5}>
        {(Object.keys(PHASES) as Phase[]).map((p) => (
          <Box key={p}>
            <Stack direction="row" justifyContent="space-between">
              <Typography fontSize="0.875rem">{PHASES[p]}</Typography>
              <Typography fontSize="0.875rem" color="text.secondary">
                {Math.round(stats.phaseShare[p] * 100)}%
              </Typography>
            </Stack>
            <LinearProgress
              aria-hidden // the percentage above says the same
              variant="determinate"
              value={stats.phaseShare[p] * 100}
              color={p === stats.weakestPhase ? "warning" : "primary"}
              sx={{ height: 6, borderRadius: 3 }}
            />
          </Box>
        ))}
      </Stack>
    </Card>
  );
}
