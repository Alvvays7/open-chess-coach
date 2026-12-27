// Your coach: the one thing to work on now, and what's behind it.
import { APP_NAME } from "@/branding";
import BackupCard from "@/components/backupCard";
import { PageTitle } from "@/components/pageTitle";
import { useGetStarted } from "@/hooks/useGetStarted";
import { nextStep } from "@/lib/nextStep";
import BackupReminder from "@/sections/coach/backupReminder";
import CoachStep from "@/sections/coach/coachStep";
import CoachTabs from "@/sections/coach/coachTabs";
import { useCoach } from "@/sections/coach/useCoach";
import { Stack } from "@mui/material";
import { useMemo } from "react";

export default function CoachPage() {
  const { hint } = useGetStarted();
  const { records, puzzles, stats, level } = useCoach();
  const step = useMemo(
    () => nextStep(records ?? [], stats, puzzles, hint),
    [records, stats, puzzles, hint]
  );

  return (
    <Stack spacing={3} sx={{ maxWidth: 760, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle title={`${APP_NAME} · Your Coach`} heading="Your coach" />
      {records && (
        <>
          <CoachStep step={step} empty={!stats} />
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
