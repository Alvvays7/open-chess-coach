// Your openings: which ones work for you, and where you go wrong in them.
import { APP_NAME } from "@/branding";
import Card from "@/components/card";
import FoldRow from "@/components/foldRow";
import { PageTitle } from "@/components/pageTitle";
import { useGetStarted } from "@/hooks/useGetStarted";
import { HISTORY_EVENT, loadHistory } from "@/lib/coachHistory";
import { plural, reviewLink } from "@/lib/nextStep";
import {
  buildOpeningStats,
  OpeningGroup,
  openingsStep,
  resultsOf,
  slipWords,
} from "@/lib/openingStats";
import { loadPuzzles, Puzzle } from "@/lib/practice";
import CoachStep from "@/sections/coach/coachStep";
import { Link, Stack, Typography } from "@mui/material";
import NextLink from "next/link";
import { useEffect, useState } from "react";

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

function OpeningRow({ g }: { g: OpeningGroup }) {
  const slip = g.slip?.error;
  const lines = g.variations
    .map((v) => v.split(":")[1]?.trim())
    .filter(Boolean);
  return (
    <FoldRow title={g.family} aside={resultsOf(g)}>
      <Stack spacing={0.75}>
        <Typography fontSize="0.875rem">
          {slip ? (
            <>
              {capital(slipWords(g))}{" "}
              <Link
                component={NextLink}
                href={reviewLink(slip.recordId, slip.error.ply)}
                color="inherit"
                whiteSpace="nowrap"
              >
                See it in the game
              </Link>
            </>
          ) : (
            "No opening mistakes here."
          )}
        </Typography>
        <Typography fontSize="0.875rem" color="text.secondary">
          {[
            `${Math.round(g.accuracy)}% accuracy`,
            g.errors.length > 1 && `${g.errors.length} opening mistakes in all`,
            g.bookUntil && `known moves until about move ${g.bookUntil}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Typography>
        {lines.length > 0 && (
          <Typography fontSize="0.875rem" color="text.secondary">
            {lines.length === 1 ? "Line" : "Lines"} you&apos;ve played:{" "}
            {lines.join(", ")}
          </Typography>
        )}
      </Stack>
    </FoldRow>
  );
}

function Side({ title, groups }: { title: string; groups: OpeningGroup[] }) {
  if (!groups.length) return null;
  // Played once with nothing to fix: worth keeping, not worth a row each.
  const once = groups.filter((g) => g.games === 1 && !g.errors.length);
  return (
    <Card
      title={title}
      action={
        <Typography fontSize="0.875rem" color="text.secondary">
          {plural(
            groups.reduce((a, g) => a + g.games, 0),
            "game"
          )}
        </Typography>
      }
    >
      {groups
        .filter((g) => !once.includes(g))
        .map((g) => (
          <OpeningRow key={g.key} g={g} />
        ))}
      {once.length > 0 && (
        <FoldRow
          title="Played once"
          aside={`${plural(once.length, "opening")}, no mistakes`}
        >
          <Stack component="ul" spacing={0.5} sx={{ m: 0, p: 0 }}>
            {once.map((g) => (
              <Typography
                key={g.key}
                component="li"
                fontSize="0.875rem"
                sx={{ listStyle: "none" }}
              >
                {g.family}{" "}
                <Typography
                  component="span"
                  fontSize="0.875rem"
                  color="text.secondary"
                >
                  {g.wins ? "won" : g.losses ? "lost" : g.draws ? "drew" : ""}{" "}
                  {Math.round(g.accuracy)}% accuracy
                </Typography>
              </Typography>
            ))}
          </Stack>
        </FoldRow>
      )}
    </Card>
  );
}

export default function OpeningsPage() {
  const { hint } = useGetStarted();
  const [mine, setMine] = useState<{
    groups: OpeningGroup[];
    puzzles: Puzzle[];
  } | null>(null);

  useEffect(() => {
    const load = () =>
      setMine({
        groups: buildOpeningStats(loadHistory()),
        puzzles: loadPuzzles(),
      });
    load();
    window.addEventListener(HISTORY_EVENT, load);
    return () => window.removeEventListener(HISTORY_EVENT, load);
  }, []);

  return (
    <Stack spacing={3} sx={{ maxWidth: 760, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle
        title={`${APP_NAME} · Your openings`}
        heading="Your openings"
      />
      {mine && (
        <>
          <CoachStep
            step={openingsStep(mine.groups, mine.puzzles, hint)}
            empty={!mine.groups.length}
          />
          <Side
            title="As White"
            groups={mine.groups.filter((g) => g.color === "w")}
          />
          <Side
            title="As Black"
            groups={mine.groups.filter((g) => g.color === "b")}
          />
        </>
      )}
    </Stack>
  );
}
