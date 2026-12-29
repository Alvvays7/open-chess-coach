import Card from "@/components/card";
import { SPEED_NAMES, summarizeTime, timeFindings } from "@/lib/clock";
import { CoachGameRecord } from "@/lib/coachHistory";
import { plural } from "@/lib/nextStep";
import { Box, Stack, Typography } from "@mui/material";
import { useMemo } from "react";

export default function ClockCard({ records }: { records: CoachGameRecord[] }) {
  const speeds = useMemo(() => summarizeTime(records), [records]);
  const games = speeds.reduce((n, s) => n + s.games, 0);
  if (!games) return null;

  return (
    <Card title="How you use your clock">
      <Stack spacing={1.5}>
        {speeds.map((s) => {
          const findings = timeFindings(s);
          return (
            <Box key={s.speed}>
              <Typography fontSize="0.875rem" color="text.secondary" mb={0.5}>
                {SPEED_NAMES[s.speed]} · {plural(s.games, "game")}
              </Typography>
              <Stack spacing={1}>
                {findings.map((f) => (
                  <Typography fontSize="0.95rem" key={f.kind}>
                    {f.text}
                  </Typography>
                ))}
              </Stack>
              {!findings.length && (
                <Typography fontSize="0.95rem">
                  {s.games < 3
                    ? `After 3 ${SPEED_NAMES[s.speed].toLowerCase()} games, I'll tell you whether rushing or time trouble causes your mistakes.`
                    : "Not enough mistakes yet to see a pattern."}
                </Typography>
              )}
            </Box>
          );
        })}
      </Stack>
      <Typography fontSize="0.8rem" color="text.secondary" mt={1.25}>
        From {games} of your games with clock times. Games from Chess.com and
        Lichess have them; pasted games often don&apos;t.
      </Typography>
    </Card>
  );
}
