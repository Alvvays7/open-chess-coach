// One quiet line under the coach: the best move in place of the one on the
// board, and why. It keeps its room on a phone while there's nothing to show.
import PrettyMoveSan from "@/components/prettyMoveSan";
import { Button, Stack, Typography } from "@mui/material";
import { Move } from "chess.js";

export default function BestMoveRow({
  move,
  played,
  off,
  onWhy,
}: {
  move?: Move;
  played: boolean; // the game's move was the best one
  off: boolean; // nothing to show, or it would give an answer away
  onWhy: () => void;
}) {
  return (
    <Stack
      direction="row"
      alignItems="center"
      spacing={1}
      data-testid="best-move"
      sx={{
        flexShrink: 0,
        height: 26,
        mt: 0.25,
        // In line with the coach's bubble.
        pl: { xs: "54px", sm: "82px" },
        // A big screen keeps the room anyway, so the words can have it.
        display: { md: off ? "none" : "flex" },
        visibility: off ? "hidden" : "visible",
      }}
    >
      {!off && move && (
        <>
          <Typography fontSize="0.875rem" color="text.secondary">
            Best move
          </Typography>
          <PrettyMoveSan
            san={move.san}
            color={move.color}
            typographyProps={{ fontSize: "0.9rem", fontWeight: 600 }}
          />
          {played && (
            <Typography fontSize="0.875rem" color="text.secondary">
              · played
            </Typography>
          )}
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={onWhy}
            sx={{ py: 0, px: 1.25, fontSize: "0.8rem", minWidth: 0 }}
          >
            Why?
          </Button>
        </>
      )}
    </Stack>
  );
}
