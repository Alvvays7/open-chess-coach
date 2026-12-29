// The card under the coach: the moves, the graph, the chat and the engine.
import LinearProgressBar from "@/components/LinearProgressBar";
import { Box, Paper, Tab, Tabs, Typography } from "@mui/material";
import { useAtom, useAtomValue } from "jotai";
import EngineLines from "./panelBody/analysisTab/engineLines";
import GameChat from "./panelBody/analysisTab/gameChat";
import Opening from "./panelBody/analysisTab/opening";
import { isRetryingAtom } from "./panelBody/analysisTab/coachModes";
import ClassificationTab from "./panelBody/classificationTab";
import GraphTab from "./panelBody/graphTab";
import GamePanel from "./panelHeader/gamePanel";
import {
  boardAtom,
  evaluationProgressAtom,
  gameEvalAtom,
  ReviewTab,
  reviewTabAtom,
} from "./states";

export default function ReviewTabs() {
  const gameEval = useAtomValue(gameEvalAtom);
  const board = useAtomValue(boardAtom);
  const progress = useAtomValue(evaluationProgressAtom);
  const isRetrying = useAtomValue(isRetryingAtom);
  const [chosen, setTab] = useAtom(reviewTabAtom);

  const tabs: { id: ReviewTab; label: string }[] = [
    { id: "moves", label: "Moves" },
    ...(gameEval
      ? ([
          { id: "graph", label: "Graph" },
          { id: "ask", label: "Ask" },
        ] as const)
      : []),
    { id: "engine", label: "Engine" },
  ];
  const tab = tabs.some((t) => t.id === chosen) ? chosen : "moves";

  // Every panel stays mounted, so a chat isn't lost by looking at the moves.
  const panel = (id: ReviewTab) => ({
    id: `review-panel-${id}`,
    role: "tabpanel",
    "aria-labelledby": `review-tab-${id}`,
    hidden: tab !== id,
  });

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: "14px",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        flex: { md: "1 0 220px" },
        minHeight: { xs: 260, md: 0 },
      }}
    >
      <Tabs
        value={tab}
        onChange={(e, value: ReviewTab) => {
          setTab(value);
          // After a click the arrow keys go back to stepping through the
          // game; with the keyboard they stay on the tabs.
          if ((e as React.MouseEvent).detail > 0)
            (e.currentTarget as HTMLElement).blur();
        }}
        variant="fullWidth"
        aria-label="Review details"
        sx={{
          flexShrink: 0,
          minHeight: 40,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        {tabs.map(({ id, label }) => (
          <Tab
            key={id}
            value={id}
            label={label}
            id={`review-tab-${id}`}
            aria-controls={`review-panel-${id}`}
            sx={{ minHeight: 40, minWidth: 0, py: 0.5, px: 0.5 }}
          />
        ))}
      </Tabs>

      <Box
        id="review-details"
        sx={{
          flex: 1,
          minHeight: 0,
          maxHeight: { xs: 480, md: "none" },
          overflowY: "auto",
          scrollbarWidth: "thin",
          p: 1.5,
        }}
        tabIndex={0}
        role="group"
        aria-label="Details"
      >
        {progress > 0 && (
          <LinearProgressBar value={progress} label="Analyzing..." />
        )}
        <Box {...panel("moves")}>
          <GamePanel />
          {board.history().length > 0 && <Opening />}
          <ClassificationTab />
        </Box>
        <Box {...panel("graph")}>
          <GraphTab />
        </Box>
        <Box {...panel("ask")}>
          <GameChat />
        </Box>
        <Box {...panel("engine")}>
          {isRetrying ? (
            <Typography fontSize="0.875rem" color="text.secondary">
              Hidden while you look for the move.
            </Typography>
          ) : (
            <EngineLines />
          )}
        </Box>
      </Box>
    </Paper>
  );
}
