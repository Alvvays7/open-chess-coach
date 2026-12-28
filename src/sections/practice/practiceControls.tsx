// The one row of buttons under a puzzle: a hint while you look for the move,
// the next puzzle once it's done.
import { Icon } from "@iconify/react";
import { Box, Button } from "@mui/material";
import NextLink from "next/link";
import GoalMenu from "./goalMenu";
import { Practice } from "./usePractice";

const SIDE = { minHeight: 46, px: 1, whiteSpace: "nowrap" } as const;

export default function PracticeControls({ practice }: { practice: Practice }) {
  const { puzzle, queue, index, done, canPlay, hints, hint, show, next } =
    practice;
  if (!puzzle || !queue) return null;

  const main = done
    ? {
        // (a ready-made one is always followed by another)
        label:
          puzzle.starter || index + 1 < queue.length ? "Next puzzle" : "Finish",
        icon: "mdi:arrow-right",
        onClick: next,
      }
    : hints < 2
      ? {
          label: hints ? "Another hint" : "Hint",
          icon: "mdi:lightbulb-outline",
          onClick: hint,
        }
      : { label: "Show me", icon: "mdi:eye-outline", onClick: show };

  return (
    <Box display="grid" gridTemplateColumns="1fr 2fr 1fr" gap={1} width="100%">
      {done && !puzzle.live && !puzzle.starter ? (
        <Button
          variant="outlined"
          color="inherit"
          component={NextLink}
          href={`/?review=${encodeURIComponent(puzzle.recordId)}&ply=${puzzle.error.ply}`}
          sx={SIDE}
        >
          See game
        </Button>
      ) : !done && hints < 2 ? (
        <Button
          variant="outlined"
          color="inherit"
          disabled={!canPlay}
          onClick={show}
          sx={SIDE}
        >
          Show me
        </Button>
      ) : (
        <span />
      )}
      <Button
        variant="contained"
        disabled={!done && !canPlay}
        startIcon={<Icon icon={main.icon} />}
        onClick={main.onClick}
        sx={SIDE}
      >
        {main.label}
      </Button>
      <GoalMenu sx={SIDE} />
    </Box>
  );
}
