import { APP_NAME } from "@/branding";
import Board from "@/sections/analysis/board";
import PanelHeader from "@/sections/analysis/panelHeader";
import PanelToolBar from "@/sections/analysis/panelToolbar";
import AnalysisTab from "@/sections/analysis/panelBody/analysisTab";
import CoachBubble from "@/sections/analysis/panelBody/analysisTab/coachBubble";
import ClassificationTab from "@/sections/analysis/panelBody/classificationTab";
import { boardAtom, gameAtom, gameEvalAtom } from "@/sections/analysis/states";
import {
  Box,
  Divider,
  Grid2 as Grid,
  Tab,
  Tabs,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import EngineSettingsButton from "@/sections/engineSettings/engineSettingsButton";
import GraphTab from "@/sections/analysis/panelBody/graphTab";
import { PageTitle } from "@/components/pageTitle";
import Hero from "@/sections/home/hero";
import { useRouter } from "next/router";
import { useOpenReviewLink } from "@/sections/analysis/hooks/useOpenReviewLink";
import { useGameInUrl } from "@/sections/analysis/hooks/useGameInUrl";
import { useOpenShareLink } from "@/sections/analysis/hooks/useOpenShareLink";

export default function GameAnalysis() {
  const theme = useTheme();
  const [tab, setTab] = useState(0);
  // Side by side from 900px (md); stacked below, with the coach under the board.
  const isLgOrGreater = useMediaQuery(theme.breakpoints.up("md"));

  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);

  const showMovesTab = game.history().length > 0 || board.history().length > 0;

  const router = useRouter();
  useOpenReviewLink();
  useOpenShareLink();
  useGameInUrl();
  const isEmpty =
    game.history().length === 0 &&
    board.history().length === 0 &&
    !router.query.gameId &&
    !router.query.lichessGameId &&
    !router.query.review &&
    !router.query.pgn &&
    !router.query.game;

  useEffect(() => {
    if (tab === 1 && !showMovesTab) setTab(0);
    if (tab === 2 && !gameEval) setTab(0);
  }, [showMovesTab, gameEval, tab]);

  if (isEmpty) {
    return (
      <>
        <PageTitle title={`${APP_NAME} · Free chess game review`} />
        <Hero />
      </>
    );
  }

  return (
    <Grid container gap={4} justifyContent="space-evenly" alignItems="start">
      <PageTitle title={`${APP_NAME} · Game Analysis`} />

      <Board />

      {/* Narrow screens: the move buttons right under the board, then the
          coach, then the other tools. */}
      {!isLgOrGreater && (
        <Box
          sx={{
            width: "100%",
            maxWidth: 720,
            mx: "auto",
            mt: -2.5,
            px: { xs: 0.5, sm: 0 },
            display: "flex",
            flexDirection: "column",
            gap: 1,
          }}
        >
          <PanelToolBar part="moves" />
          <CoachBubble />
          <PanelToolBar part="tools" />
        </Box>
      )}

      <Grid
        container
        justifyContent="start"
        alignItems="center"
        border={1}
        borderColor="divider"
        sx={{
          borderRadius: "14px",
          backgroundColor: "background.paper",
          boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.04)",
        }}
        padding={{ xs: "10px 5px 20px", sm: 2 }}
        style={{
          maxWidth: "1200px",
        }}
        rowGap={2}
        height={{ xs: tab === 1 ? "40rem" : "auto", md: "calc(100vh - 100px)" }}
        overflow={{ md: "auto" }}
        display="flex"
        flexDirection="column"
        flexWrap="nowrap"
        size={{
          xs: 12,
          md: "grow",
        }}
      >
        {isLgOrGreater && (
          <Box width="100%">
            <PanelHeader key="analysis-panel-header" />
            <Divider sx={{ marginX: "5%", marginTop: 2.5 }} />
          </Box>
        )}

        {!isLgOrGreater && <PanelHeader key="analysis-panel-header" />}

        {!isLgOrGreater && (
          <Box
            width="95%"
            sx={{
              borderBottom: 1,
              borderColor: "divider",
              marginX: { sm: "5%", xs: undefined },
            }}
          >
            <Tabs
              value={tab}
              onChange={(_, newValue) => setTab(newValue)}
              aria-label="basic tabs example"
              variant="fullWidth"
              sx={{ minHeight: 0 }}
            >
              <Tab
                label="Analysis"
                id="tab0"
                icon={<Icon icon="mdi:magnify" height={15} />}
                iconPosition="start"
                sx={{
                  textTransform: "none",
                  minHeight: 15,
                  padding: "5px 0em 12px",
                }}
                disableFocusRipple
              />

              <Tab
                label="Moves"
                id="tab1"
                icon={<Icon icon="mdi:format-list-bulleted" height={15} />}
                iconPosition="start"
                sx={{
                  textTransform: "none",
                  minHeight: 15,
                  display: showMovesTab ? undefined : "none",
                  padding: "5px 0em 12px",
                }}
                disableFocusRipple
              />

              <Tab
                label="Graph"
                id="tab2"
                icon={<Icon icon="mdi:chart-line" height={15} />}
                iconPosition="start"
                sx={{
                  textTransform: "none",
                  minHeight: 15,
                  display: gameEval ? undefined : "none",
                  padding: "5px 0em 12px",
                }}
                disableFocusRipple
              />
            </Tabs>
          </Box>
        )}

        <GraphTab
          role="tabpanel"
          hidden={tab !== 2 && !isLgOrGreater}
          id="tabContent2"
        />

        <AnalysisTab
          role="tabpanel"
          hidden={tab !== 0 && !isLgOrGreater}
          id="tabContent0"
        />

        <ClassificationTab
          role="tabpanel"
          hidden={tab !== 1 && !isLgOrGreater}
          id="tabContent1"
        />

        {isLgOrGreater && (
          <Box
            width="100%"
            sx={{
              position: "sticky",
              bottom: { xs: "-20px", sm: -16 },
              mt: "auto",
              pb: 1,
              bgcolor: "background.paper",
              zIndex: 2,
            }}
          >
            <Divider sx={{ marginBottom: 1 }} />
            <PanelToolBar key="review-panel-toolbar" />
          </Box>
        )}
      </Grid>

      {isLgOrGreater && <EngineSettingsButton />}
    </Grid>
  );
}
