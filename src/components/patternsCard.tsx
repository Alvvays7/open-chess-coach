import { CoachGameRecord } from "@/lib/coachHistory";
import { depthKnown, findPatterns } from "@/lib/patterns";
import { Box, Chip, Link, Paper, Stack, Typography } from "@mui/material";
import NextLink from "next/link";
import { useMemo } from "react";

const reviewLink = (recordId: string, ply: number) =>
  `/?review=${encodeURIComponent(recordId)}&ply=${ply}`;

const times = (n: number) => (n === 1 ? "once" : `${n} times`);
const inGames = (n: number) => `in ${n} game${n === 1 ? "" : "s"}`;

// The student's recurring mistakes, worst first, each with the moves that
// show it. Engine facts only: this needs no AI.
export default function PatternsCard({
  records,
}: {
  records: CoachGameRecord[];
}) {
  const patterns = useMemo(() => findPatterns(records), [records]);
  const unknownDepth = useMemo(
    () =>
      records.flatMap((r) => r.errors ?? []).length - depthKnown(records) > 0,
    [records]
  );
  if (records.length < 3) return null;

  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, mb: 3 }}
      component="section"
      aria-labelledby="patterns-title"
    >
      <Typography variant="subtitle1" gutterBottom id="patterns-title">
        What keeps costing you points
      </Typography>
      {patterns.length ? (
        <Stack component="ol" spacing={2} sx={{ m: 0, pl: 2.5 }}>
          {patterns.map((p) => (
            <Box component="li" key={p.id}>
              <Typography fontWeight={600} fontSize="0.95rem">
                {p.title}
                <Typography
                  component="span"
                  color="text.secondary"
                  fontWeight={400}
                  fontSize="0.9rem"
                >
                  {" "}
                  · {times(p.count)} {inGames(p.games)}
                </Typography>
              </Typography>
              <Typography fontSize="0.95rem" mt={0.25}>
                {p.text}
              </Typography>
              <Stack
                direction="row"
                flexWrap="wrap"
                gap={1}
                mt={1}
                alignItems="center"
              >
                {p.examples.map((e) => (
                  <Chip
                    key={`${e.recordId}-${e.ply}`}
                    component={NextLink}
                    href={reviewLink(e.recordId, e.ply)}
                    clickable
                    variant="outlined"
                    size="small"
                    label={`${e.label} vs ${e.opponent}`}
                  />
                ))}
                {p.puzzles && (
                  <Link
                    href={p.puzzles.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    fontSize="0.85rem"
                    color="inherit"
                  >
                    {p.puzzles.label} ↗
                  </Link>
                )}
              </Stack>
            </Box>
          ))}
        </Stack>
      ) : (
        <Typography fontSize="0.95rem">
          No mistake has come up twice yet. Keep reviewing your games and
          I&apos;ll spot what repeats.
        </Typography>
      )}
      <Typography fontSize="0.8rem" color="text.secondary" mt={1.5}>
        From the engine&apos;s review of your {records.length} games. Click a
        move to see it.
        {unknownDepth &&
          " Some older games don't say how far ahead the punishment came; review them again to count them."}
      </Typography>
    </Paper>
  );
}
