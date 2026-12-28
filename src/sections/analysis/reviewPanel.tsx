// Everything beside the board (under it on a phone): the coach, the details
// and the buttons.
import EngineSettingsDialog from "@/sections/engineSettings/engineSettingsDialog";
import { Box, Stack } from "@mui/material";
import { useAtom } from "jotai";
import { useAnalyze } from "./hooks/useAnalyze";
import { useRecordCoachStats } from "./hooks/useRecordCoachStats";
import CoachBubble from "./panelBody/analysisTab/coachBubble";
import GameSummary from "./panelBody/analysisTab/gameSummary";
import ShareGame from "./panelBody/analysisTab/shareGame";
import LoadGame from "./panelHeader/loadGame";
import { AskToReplace } from "./playFromHere";
import ReviewControls from "./reviewControls";
import ReviewTabs from "./reviewTabs";
import { reviewDialogAtom } from "./states";

export default function ReviewPanel() {
  useRecordCoachStats();
  const { analyze, ready } = useAnalyze();
  const [dialog, setDialog] = useAtom(reviewDialogAtom);

  return (
    <Stack
      spacing={1.5}
      sx={{
        width: "100%",
        maxWidth: { xs: 720, md: 480 },
        flex: { md: 1 },
        minWidth: 0,
        // As tall as the board with its two player rows.
        height: { md: "calc(100dvh - 92px)" },
      }}
    >
      {/* Long words scroll here on a big screen, so the rest stays put. */}
      <Box
        sx={{
          minHeight: { xs: 150, md: 196 },
          flexShrink: { xs: 0, md: 1 },
          overflowY: { md: "auto" },
        }}
      >
        <CoachBubble />
        <LoadGame />
      </Box>
      <ReviewTabs />
      <ReviewControls analyze={analyze} readyToAnalyze={ready} />

      <GameSummary />
      <ShareGame />
      <AskToReplace />
      <EngineSettingsDialog
        open={dialog === "settings"}
        onClose={() => setDialog(null)}
      />
    </Stack>
  );
}
