import { askAi, isAiConfigured, loadAiSettings } from "@/lib/ai";
import { buildExplainMovePrompt, COACH_SYSTEM } from "@/lib/coach";
import { usePlayersData } from "@/hooks/usePlayersData";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Typography,
} from "@mui/material";
import { Icon } from "@iconify/react";
import { atom, useAtom, useAtomValue } from "jotai";
import NextLink from "next/link";
import { useState } from "react";
import CoachText from "@/components/coachText";
import { currentPositionAtom, gameAtom } from "../../states";

type Explanation =
  | { status: "loading" }
  | { status: "done"; text: string }
  | { status: "error"; text: string };

// Kept across move navigation, keyed by the position + move, so going back shows it again.
const explanationsAtom = atom<Record<string, Explanation>>({});

export default function ExplainMove() {
  const position = useAtomValue(currentPositionAtom);
  const { white, black } = usePlayersData(gameAtom);
  const [explanations, setExplanations] = useAtom(explanationsAtom);
  const [notConfigured, setNotConfigured] = useState(false);

  const move = position.lastMove;
  const before = position.lastEval;
  if (!move || !before || !position.eval || !position.currentMoveIdx) {
    return null;
  }

  const key = `${move.before}|${move.san}`;
  const current = explanations[key];

  const handleExplain = async () => {
    const settings = loadAiSettings();
    if (!isAiConfigured(settings)) {
      setNotConfigured(true);
      return;
    }
    setNotConfigured(false);
    setExplanations((e) => ({ ...e, [key]: { status: "loading" } }));

    const prompt = buildExplainMovePrompt({
      fenBefore: move.before,
      fenAfter: move.after,
      san: move.san,
      color: move.color,
      moveNumber: Math.ceil(position.currentMoveIdx! / 2),
      classification: position.eval?.moveClassification,
      linesBefore: before.lines,
      lineAfter: position.eval?.lines[0],
      bestMoveUci: before.bestMove,
      playerRating: move.color === "w" ? white.rating : black.rating,
      opening: position.eval?.opening ?? position.opening,
    });

    try {
      const text = await askAi(settings, {
        system: COACH_SYSTEM,
        prompt,
        maxTokens: 400,
      });
      setExplanations((e) => ({
        ...e,
        [key]: { status: "done", text: text.trim() || "(empty answer)" },
      }));
    } catch (err) {
      setExplanations((e) => ({
        ...e,
        [key]: {
          status: "error",
          text: err instanceof Error ? err.message : String(err),
        },
      }));
    }
  };

  return (
    <Box sx={{ width: "100%" }}>
      {(!current || current.status === "error") && (
        <Button
          fullWidth
          variant="outlined"
          size="small"
          startIcon={<Icon icon="mdi:creation-outline" />}
          onClick={handleExplain}
          sx={{ color: "text.primary" }}
        >
          {current?.status === "error" ? "Try again" : "Explain this move"}
        </Button>
      )}

      {notConfigured && (
        <Alert severity="info" sx={{ mt: 1 }}>
          Connect an AI first in{" "}
          <Link component={NextLink} href="/ai-settings">
            AI Coach Settings
          </Link>
          . Free options are available.
        </Alert>
      )}

      {current?.status === "loading" && (
        <Box
          sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}
          aria-live="polite"
        >
          <CircularProgress size={16} />
          <Typography fontSize="0.85rem" color="text.secondary">
            The coach is thinking…
          </Typography>
        </Box>
      )}

      {current?.status === "done" && (
        <Box
          sx={{
            mt: 1,
            p: 1.5,
            borderRadius: 2,
            bgcolor: "action.hover",
            border: 1,
            borderColor: "divider",
          }}
        >
          <Typography
            fontSize="0.75rem"
            color="text.secondary"
            sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.5 }}
          >
            <Icon icon="mdi:robot-outline" /> Coach
          </Typography>
          <Typography fontSize="0.9rem">
            <CoachText text={current.text} />
          </Typography>
        </Box>
      )}

      {current?.status === "error" && (
        <Alert severity="error" sx={{ mt: 1, wordBreak: "break-word" }}>
          {current.text}{" "}
          <Link component={NextLink} href="/ai-settings">
            Check AI settings
          </Link>
        </Alert>
      )}
    </Box>
  );
}
