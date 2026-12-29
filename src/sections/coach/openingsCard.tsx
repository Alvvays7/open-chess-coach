import Card from "@/components/card";
import { CoachStats } from "@/lib/coachHistory";
import { plural } from "@/lib/nextStep";
import { Link, Stack, Typography } from "@mui/material";
import NextLink from "next/link";

export default function OpeningsCard({ stats }: { stats: CoachStats }) {
  if (!stats.openings.length) return null;
  return (
    <Card
      title="Your openings"
      action={
        <Link
          component={NextLink}
          href="/openings"
          color="inherit"
          fontSize="0.875rem"
        >
          Where you go wrong →
        </Link>
      }
    >
      <Stack component="ul" spacing={0.75} sx={{ m: 0, p: 0 }}>
        {stats.openings.map((o) => (
          <Stack
            key={o.name}
            component="li"
            direction="row"
            justifyContent="space-between"
            gap={2}
          >
            <Typography fontSize="0.875rem">{o.name}</Typography>
            <Typography
              fontSize="0.875rem"
              color="text.secondary"
              whiteSpace="nowrap"
            >
              {plural(o.games, "game")} · {Math.round(o.score * 100)}% score
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
