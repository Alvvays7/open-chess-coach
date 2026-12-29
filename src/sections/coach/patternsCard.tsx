// The student's recurring mistakes, worst first, each with the moves that
// show it. Engine facts only: this needs no AI.
import Card from "@/components/card";
import FoldRow from "@/components/foldRow";
import { CoachGameRecord } from "@/lib/coachHistory";
import { plural, reviewLink, times } from "@/lib/nextStep";
import { depthKnown, findPatterns } from "@/lib/patterns";
import { Chip, Link, Stack, Typography } from "@mui/material";
import NextLink from "next/link";
import { useMemo } from "react";

export default function PatternsCard({
  records,
}: {
  records: CoachGameRecord[];
}) {
  const patterns = useMemo(() => findPatterns(records), [records]);
  const unknownDepth =
    records.flatMap((r) => r.errors ?? []).length > depthKnown(records);
  if (records.length < 3) return null;

  return (
    <Card title="What keeps costing you points">
      {patterns.map((p) => (
        <FoldRow
          key={p.id}
          title={p.title}
          aside={`${times(p.count)} in ${plural(p.games, "game")}`}
        >
          <Typography fontSize="0.95rem">{p.text}</Typography>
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
                fontSize="0.875rem"
                color="inherit"
              >
                {p.puzzles.label} ↗
              </Link>
            )}
          </Stack>
        </FoldRow>
      ))}
      {!patterns.length && (
        <Typography fontSize="0.95rem">
          No mistake has come up twice yet. Keep reviewing your games and
          I&apos;ll spot what repeats.
        </Typography>
      )}
      {unknownDepth && (
        <Typography fontSize="0.8rem" color="text.secondary" mt={1}>
          Some older games don&apos;t say how far ahead the punishment came;
          review them again to count them.
        </Typography>
      )}
    </Card>
  );
}
