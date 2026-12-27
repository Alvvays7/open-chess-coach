// The one row of buttons under a review: Back, Next and More. They step
// through the game, or through the line the coach is showing.
import { useChessActions } from "@/hooks/useChessActions";
import { isTypingOrShortcut } from "@/lib/helpers";
import { Icon } from "@iconify/react";
import { Box, Button } from "@mui/material";
import { useAtomValue, useSetAtom } from "jotai";
import { useEffect } from "react";
import MoreMenu from "./moreMenu";
import {
  coachModeAtom,
  isRetryingAtom,
  lineStepsAtom,
} from "./panelBody/analysisTab/coachModes";
import {
  boardAtom,
  boardOrientationAtom,
  evaluationProgressAtom,
  gameAtom,
  gameEvalAtom,
} from "./states";

const SIDE = { minHeight: 46, px: 1, whiteSpace: "nowrap" } as const;

interface Props {
  analyze: () => void;
  readyToAnalyze: boolean;
}

export default function ReviewControls({ analyze, readyToAnalyze }: Props) {
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const progress = useAtomValue(evaluationProgressAtom);
  const mode = useAtomValue(coachModeAtom);
  const isRetrying = useAtomValue(isRetryingAtom);
  const line = useAtomValue(lineStepsAtom);
  const flip = useSetAtom(boardOrientationAtom);
  const {
    setPgn,
    playMove,
    undoMove,
    resetToStartingPosition: toStart,
  } = useChessActions(boardAtom);

  const moves = game.history();
  const played = board.history();
  const ply = played.length;
  const onGame = moves.slice(0, ply).join() === played.join();

  const playNext = () => {
    const move = game.history({ verbose: true })[ply];
    if (!move) return;
    // The comment holds the player's clock.
    const comment = game
      .getComments()
      .find((c) => c.fen === move.after)?.comment;
    playMove({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
      comment,
    });
  };

  const back = line?.back ?? (ply > 0 ? undoMove : undefined);
  const next =
    line?.next ??
    // While you look for a better move, Next would play the old one.
    (onGame && ply < moves.length && !isRetrying ? playNext : undefined);
  const toEnd = moves.length ? () => setPgn(game.pgn()) : undefined;

  // The one big button.
  const main =
    !gameEval && !progress && ply === 0 && moves.length
      ? {
          label: "Analyze",
          icon: "mdi:magnify",
          onClick: readyToAnalyze ? analyze : undefined,
        }
      : gameEval && mode.kind === "normal" && ply === 0
        ? { label: "Start review", icon: "mdi:play", onClick: next }
        : gameEval && !line && onGame && ply > 0 && ply === moves.length
          ? {
              label: "Back to summary",
              icon: undefined,
              onClick: () => toStart(),
            }
          : { label: "Next", icon: undefined, onClick: next };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingOrShortcut(e)) return;
      // Menus, tabs and dialogs use the arrow keys themselves.
      if (
        (e.target as Element | null)?.closest?.(
          "[role=menu], [role=tablist], [role=dialog]"
        )
      )
        return;
      const action = {
        ArrowLeft: back,
        ArrowRight: next,
        ArrowUp: toEnd,
        ArrowDown: ply > 0 ? () => toStart() : undefined,
        f: () => flip((white) => !white),
      }[e.key];
      if (!action) return;
      e.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "1fr 2fr 1fr",
        gap: 1,
        // On a phone the row stays at the bottom of the screen.
        position: { xs: "sticky", md: "static" },
        bottom: 0,
        zIndex: 2,
        mx: { xs: -1.5, md: 0 },
        px: { xs: 1.5, md: 0 },
        pt: { xs: 1, md: 0 },
        pb: { xs: "max(8px, env(safe-area-inset-bottom))", md: 0 },
        bgcolor: { xs: "background.default", md: "transparent" },
      }}
    >
      <Button
        variant="outlined"
        color="inherit"
        startIcon={<Icon icon="mdi:chevron-left" />}
        disabled={!back}
        onClick={() => back?.()}
        sx={SIDE}
      >
        Back
      </Button>
      <Button
        variant="contained"
        startIcon={main.icon && <Icon icon={main.icon} />}
        endIcon={
          main.label === "Next" ? <Icon icon="mdi:chevron-right" /> : undefined
        }
        disabled={!main.onClick}
        onClick={() => main.onClick?.()}
        sx={{ ...SIDE, fontSize: "1rem" }}
      >
        {main.label}
      </Button>
      <MoreMenu
        analyze={!progress && readyToAnalyze ? analyze : undefined}
        toStart={ply > 0 ? () => toStart() : undefined}
        toEnd={onGame && ply === moves.length ? undefined : toEnd}
        flip={() => flip((white) => !white)}
        sx={SIDE}
      />
    </Box>
  );
}
