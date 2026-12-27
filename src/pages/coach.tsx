// Your coach: the one thing to work on now, and what's behind it.
import { APP_NAME } from "@/branding";
import BackupCard from "@/components/backupCard";
import { PageTitle } from "@/components/pageTitle";
import { useGetStarted } from "@/hooks/useGetStarted";
import { nextStep } from "@/lib/nextStep";
import BackupReminder from "@/sections/coach/backupReminder";
import CoachTabs from "@/sections/coach/coachTabs";
import { useCoach } from "@/sections/coach/useCoach";
import StartHere from "@/sections/loadGame/startHere";
import CoachSays from "@/sections/playCoach/coachSays";
import { Box, Button, Stack } from "@mui/material";
import NextLink from "next/link";
import { useMemo, useState } from "react";

export default function CoachPage() {
  const { hint } = useGetStarted();
  const { records, puzzles, stats, level } = useCoach();
  // The box that reviews your games. Once open it stays, so a review that
  // began there keeps going while the page fills in.
  const [reviewing, setReviewing] = useState(false);
  const step = useMemo(
    () => nextStep(records ?? [], stats, puzzles, hint),
    [records, stats, puzzles, hint]
  );
  const { talk, action } = step;

  return (
    <Stack spacing={3} sx={{ maxWidth: 760, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle title={`${APP_NAME} · Your Coach`} heading="Your coach" />
      {records && (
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
                  <Button
                    variant="contained"
                    onClick={() => setReviewing(true)}
                  >
                    {action.label}
                  </Button>
                )}
              </Box>
            )}
          </CoachSays>
          {(!stats || reviewing) && (
            <StartHere onStart={() => setReviewing(true)} />
          )}
          {stats ? (
            <>
              <BackupReminder games={records.length} />
              <CoachTabs records={records} stats={stats} level={level} />
            </>
          ) : (
            <BackupCard restoreOnlyIfEmpty refresh={0} />
          )}
        </>
      )}
    </Stack>
  );
}
