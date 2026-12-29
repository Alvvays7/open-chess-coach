// The moves so far, two to a row. The newest is always in view.
import { Box, Stack, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { useEffect, useRef } from "react";
import { moveNumber } from "@/lib/boardFacts";
import { currentOpening } from "@/lib/coachVoice";

export default function MoveList({ game }: { game: Chess }) {
  const list = useRef<HTMLDivElement>(null);
  const moves = game.history({ verbose: true });
  // Playing on from a review can start with a move by Black.
  const blackFirst = moves[0]?.color === "b";
  const opening = currentOpening(game);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [moves.length]);

  return (
    <Stack
      sx={{ flex: "1 1 0", minHeight: 0, borderTop: 1, borderColor: "divider" }}
    >
      {opening && (
        <Typography
          fontSize="0.875rem"
          color="text.secondary"
          noWrap
          title={opening}
          pt={1.5}
        >
          {opening}
        </Typography>
      )}
      <Box
        ref={list}
        role="region"
        aria-label="Moves"
        tabIndex={0}
        sx={{
          flex: "1 1 0",
          minHeight: 0,
          overflowY: "auto",
          scrollbarWidth: "thin",
          display: "grid",
          gridTemplateColumns: "2.5rem 6rem 1fr",
          gridAutoRows: "min-content",
          rowGap: 0.25,
          pt: 1.25,
        }}
      >
        {moves.map((move, i) => {
          const latest = i === moves.length - 1;
          return [
            (i === 0 || move.color === "w") && (
              <Typography
                key={`n${i}`}
                fontSize="0.875rem"
                color="text.secondary"
                py={0.5}
              >
                {moveNumber(move)}.
              </Typography>
            ),
            i === 0 && blackFirst && (
              <Typography key="skipped" fontSize="0.875rem" px={1} py={0.25}>
                …
              </Typography>
            ),
            <Box key={i}>
              <Typography
                component="span"
                fontSize="0.875rem"
                sx={{
                  display: "inline-block",
                  px: 1,
                  py: 0.25,
                  borderRadius: 1.5,
                  transition: "background-color 200ms",
                  bgcolor: latest ? "action.selected" : "transparent",
                  fontWeight: latest ? 600 : 400,
                }}
              >
                {move.san}
              </Typography>
            </Box>,
          ];
        })}
      </Box>
    </Stack>
  );
}
