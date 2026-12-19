import { asset } from "@/lib/asset";
import CoachText from "@/components/coachText";
import { useChessActions } from "@/hooks/useChessActions";
import { usePlayersData } from "@/hooks/usePlayersData";
import { askAi, isAiConfigured, loadAiSettings } from "@/lib/ai";
import { buildGameSummaryPrompt, COACH_SYSTEM } from "@/lib/coach";
import { buildGameReport, formatMoveLabel, ReportMove } from "@/lib/gameReport";
import { buildRecord, upsertRecord } from "@/lib/coachHistory";
import { Icon } from "@iconify/react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  List,
  ListItemButton,
  ListItemText,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { atom, useAtom, useAtomValue } from "jotai";
import Image from "next/image";
import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  boardAtom,
  boardOrientationAtom,
  currentPositionAtom,
  gameAtom,
  gameEvalAtom,
} from "../../states";

type Summary =
  | { status: "loading" }
  | { status: "done"; text: string }
  | { status: "error"; text: string };

// Cached per game + side, so reopening the dialog doesn't call the AI again.
const summariesAtom = atom<Record<string, Summary>>({});

export default function GameSummary() {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const orientation = useAtomValue(boardOrientationAtom);
  const position = useAtomValue(currentPositionAtom);
  const { white, black } = usePlayersData(gameAtom);
  const { goToMove } = useChessActions(boardAtom);
  const [summaries, setSummaries] = useAtom(summariesAtom);

  const [open, setOpen] = useState(false);
  const [student, setStudent] = useState<"w" | "b">(orientation ? "w" : "b");
  const [notConfigured, setNotConfigured] = useState(false);

  // Default to the side the board is shown from (Chesskit flips it for the user).
  useEffect(() => {
    if (open) setStudent(orientation ? "w" : "b");
  }, [open, orientation]);

  const report = useMemo(
    () =>
      gameEval && game.history().length
        ? buildGameReport(game, gameEval, student)
        : undefined,
    [game, gameEval, student]
  );

  if (!gameEval || !report) return null;

  const key = `${game.pgn()}|${student}`;
  const summary = summaries[key];
  const opening =
    [...gameEval.positions].reverse().find((p) => p.opening)?.opening ??
    position.opening;

  const handleGenerate = async () => {
    const settings = loadAiSettings();
    if (!isAiConfigured(settings)) {
      setNotConfigured(true);
      return;
    }
    setNotConfigured(false);
    setSummaries((s) => ({ ...s, [key]: { status: "loading" } }));
    try {
      const text = await askAi(settings, {
        system: COACH_SYSTEM,
        prompt: buildGameSummaryPrompt({
          report,
          student,
          headers: game.getHeaders(),
          accuracy: gameEval.accuracy,
          gameRating: gameEval.estimatedElo,
          studentRating: student === "w" ? white.rating : black.rating,
          opening,
        }),
        maxTokens: 700,
      });
      setSummaries((s) => ({
        ...s,
        [key]: { status: "done", text: text.trim() || "(empty answer)" },
      }));
    } catch (err) {
      setSummaries((s) => ({
        ...s,
        [key]: {
          status: "error",
          text: err instanceof Error ? err.message : String(err),
        },
      }));
    }
  };

  const jumpTo = (m: ReportMove) => {
    goToMove(m.idx, game);
    setOpen(false);
  };

  const missedIdx = new Set(report.missedChances.map(({ reply }) => reply.idx));

  const momentItem = (m: ReportMove) => (
    <ListItemButton key={m.idx} onClick={() => jumpTo(m)} dense>
      {m.classification && (
        <Image
          src={asset(`icons/${m.classification}.png`)}
          alt={m.classification}
          width={18}
          height={18}
          style={{ marginRight: 10 }}
        />
      )}
      <ListItemText
        primary={`${formatMoveLabel(m)} — ${m.classification}${
          missedIdx.has(m.idx) ? " · missed the opponent's mistake" : ""
        }`}
        secondary={`Best: ${m.bestSan ?? "?"} · eval ${m.evalBefore} → ${m.evalAfter}`}
      />
    </ListItemButton>
  );

  return (
    <>
      <Button
        variant="contained"
        size="small"
        startIcon={<Icon icon="mdi:school-outline" />}
        onClick={() => setOpen(true)}
        sx={{ mt: 1 }}
      >
        Coach: review this game
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ pr: 6 }}>
          Game review
          <IconButton
            aria-label="Close"
            onClick={() => setOpen(false)}
            sx={{ position: "absolute", right: 8, top: 8 }}
          >
            <Icon icon="mdi:close" />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2 }}>
            <Typography fontSize="0.9rem">I played</Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={student}
              onChange={(_, v) => {
                if (!v) return;
                setStudent(v);
                // Tell the Coach page which side you played in this game.
                upsertRecord(buildRecord(game, gameEval, v));
              }}
            >
              <ToggleButton value="w">White</ToggleButton>
              <ToggleButton value="b">Black</ToggleButton>
            </ToggleButtonGroup>
          </Box>

          <Typography variant="subtitle2" gutterBottom>
            Your key moments
          </Typography>
          {report.keyMoments.length ? (
            <List dense disablePadding>
              {report.keyMoments.map((m) => momentItem(m))}
            </List>
          ) : (
            <Typography fontSize="0.9rem" color="text.secondary">
              No inaccuracies or worse. Clean game!
            </Typography>
          )}

          <Box sx={{ mt: 3 }}>
            {(!summary || summary.status === "error") && (
              <Button
                fullWidth
                variant="outlined"
                startIcon={<Icon icon="mdi:robot-outline" />}
                onClick={handleGenerate}
              >
                {summary?.status === "error"
                  ? "Try again"
                  : "Write my game summary (AI)"}
              </Button>
            )}

            {notConfigured && (
              <Alert severity="info" sx={{ mt: 1 }}>
                Connect an AI first in{" "}
                <Link component={NextLink} href="/ai-settings">
                  AI Coach Settings
                </Link>
                . The key moments above work without one.
              </Alert>
            )}

            {summary?.status === "loading" && (
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1 }}
                aria-live="polite"
              >
                <CircularProgress size={16} />
                <Typography fontSize="0.9rem" color="text.secondary">
                  The coach is reviewing your game…
                </Typography>
              </Box>
            )}

            {summary?.status === "done" && (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: "action.hover",
                  borderLeft: 3,
                  borderColor: "primary.main",
                }}
              >
                <Typography fontSize="0.95rem" lineHeight={1.6}>
                  <CoachText text={summary.text} />
                </Typography>
              </Box>
            )}

            {summary?.status === "error" && (
              <Alert severity="error" sx={{ mt: 1, wordBreak: "break-word" }}>
                {summary.text}{" "}
                <Link component={NextLink} href="/ai-settings">
                  Check AI settings
                </Link>
              </Alert>
            )}
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
}
