// The coach on your stage and your next goal, with one button that helps.
import { ROADMAP } from "@/data/roadmap";
import { useGetStarted } from "@/hooks/useGetStarted";
import StartHere from "@/sections/loadGame/startHere";
import CoachSays from "@/sections/playCoach/coachSays";
import { Button, Stack, Typography } from "@mui/material";
import NextLink from "next/link";
import { useState } from "react";
import { Roadmap } from "./useRoadmap";

export default function Hero({ roadmap }: { roadmap: Roadmap }) {
  const { talk, cleared, current, passed, puzzles, enoughGames } = roadmap;
  const { connected } = useGetStarted();
  // The box that reviews your games. It stays open, so a review that began
  // there keeps going.
  const [reviewing, setReviewing] = useState(false);
  // Until the goals can be checked, reviewing games comes first.
  const review = passed < ROADMAP.length && !enoughGames;

  return (
    <>
      <CoachSays talk={talk}>
        <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
          {cleared && current && (
            <Button
              variant="contained"
              onClick={() => roadmap.rating.type(String(current.to))}
            >
              Move up to stage {passed + 2}
            </Button>
          )}
          {review && !reviewing && (
            <Button variant="contained" onClick={() => setReviewing(true)}>
              {connected ? "Review my recent games" : "Add my username"}
            </Button>
          )}
          {puzzles.due > 0 && (
            <Button
              component={NextLink}
              href="/practice"
              variant={cleared || review ? "outlined" : "contained"}
              color={cleared || review ? "inherit" : "primary"}
            >
              Practice my mistakes ({puzzles.due})
            </Button>
          )}
          {puzzles.total > 0 && !puzzles.due && (
            <Typography fontSize="0.875rem" color="text.secondary">
              All practiced for today
            </Typography>
          )}
        </Stack>
      </CoachSays>
      {reviewing && <StartHere />}
    </>
  );
}
