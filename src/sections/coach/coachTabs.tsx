// What's behind the coach's advice, one tab at a time.
import BackupCard from "@/components/backupCard";
import Card from "@/components/card";
import CoachChat from "@/components/coachChat";
import ProgressCharts from "@/components/progressCharts";
import { CoachGameRecord, CoachStats } from "@/lib/coachHistory";
import { POOL_LABELS } from "@/lib/ratingScale";
import { Box, Link, Stack, Tab, Tabs } from "@mui/material";
import NextLink from "next/link";
import { ReactNode, useState } from "react";
import ClockCard from "./clockCard";
import OpeningsCard from "./openingsCard";
import PatternsCard from "./patternsCard";
import PhasesCard from "./phasesCard";
import ReviewedGames from "./reviewedGames";
import { Level } from "./useCoach";
import WeeklyPlan from "./weeklyPlan";

const TABS = ["Mistakes", "Progress", "Ask", "Games"] as const;
type TabName = (typeof TABS)[number];

interface Props {
  records: CoachGameRecord[];
  stats: CoachStats;
  level: Level;
}

export default function CoachTabs({ records, stats, level }: Props) {
  const [tab, setTab] = useState<TabName>("Mistakes");

  const panels: Record<TabName, ReactNode> = {
    Mistakes: (
      <>
        <PatternsCard records={records} />
        <PhasesCard stats={stats} />
        <ClockCard records={records} />
      </>
    ),
    Progress: (
      <>
        <Card
          title="Your progress"
          action={
            <Link
              component={NextLink}
              href="/roadmap"
              color="inherit"
              fontSize="0.875rem"
            >
              Your roadmap →
            </Link>
          }
        >
          <ProgressCharts records={records} />
        </Card>
        <OpeningsCard stats={stats} />
      </>
    ),
    Ask: (
      <>
        <CoachChat
          records={records}
          stats={stats}
          rating={Number(level.rating) || undefined}
          goal={Number(level.goal) || undefined}
          ratingSite={POOL_LABELS[level.pool]}
        />
        <WeeklyPlan records={records} stats={stats} level={level} />
      </>
    ),
    Games: (
      <>
        <ReviewedGames records={records} />
        <BackupCard restoreOnlyIfEmpty refresh={records.length} />
      </>
    ),
  };

  return (
    <Box>
      <Tabs
        value={tab}
        onChange={(_, value: TabName) => setTab(value)}
        variant="fullWidth"
        aria-label="More from your coach"
        sx={{ minHeight: 40, mb: 2, borderBottom: 1, borderColor: "divider" }}
      >
        {TABS.map((name) => (
          <Tab
            key={name}
            value={name}
            label={name}
            id={`coach-tab-${name}`}
            aria-controls={`coach-panel-${name}`}
            sx={{ minHeight: 40, minWidth: 0, py: 0.5, px: 0.5 }}
          />
        ))}
      </Tabs>
      {TABS.map((name) => (
        <Box
          key={name}
          id={`coach-panel-${name}`}
          role="tabpanel"
          aria-labelledby={`coach-tab-${name}`}
          hidden={name !== tab}
        >
          {/* The chat and the plan stay, so looking elsewhere loses nothing. */}
          {(name === tab || name === "Ask") && (
            <Stack spacing={2}>{panels[name]}</Stack>
          )}
        </Box>
      ))}
    </Box>
  );
}
