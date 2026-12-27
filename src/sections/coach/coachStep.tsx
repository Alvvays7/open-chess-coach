// The coach's words with the one button to press next, and the box that
// reviews your games when that's the next step.
import { NextStep } from "@/lib/nextStep";
import StartHere from "@/sections/loadGame/startHere";
import CoachSays from "@/sections/playCoach/coachSays";
import { Box, Button } from "@mui/material";
import NextLink from "next/link";
import { useState } from "react";

interface Props {
  step: NextStep;
  empty: boolean; // nothing to show yet: the box is open from the start
}

export default function CoachStep({ step: { talk, action }, empty }: Props) {
  // Once open the box stays, so a review that began there keeps going while
  // the page fills in.
  const [reviewing, setReviewing] = useState(false);
  const review = () => setReviewing(true);

  return (
    <>
      <CoachSays talk={talk}>
        {action && (action.href || !reviewing) && (
          <Box>
            {action.href ? (
              <Button
                variant="contained"
                component={NextLink}
                href={action.href}
              >
                {action.label}
              </Button>
            ) : (
              <Button variant="contained" onClick={review}>
                {action.label}
              </Button>
            )}
          </Box>
        )}
      </CoachSays>
      {(empty || reviewing) && <StartHere onStart={review} />}
    </>
  );
}
