// The moves so far, two to a row. The newest is always in view.
import { Box, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { useEffect, useRef } from "react";

export default function MoveList({ game }: { game: Chess }) {
  const list = useRef<HTMLDivElement>(null);
  const moves = game.history();

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [moves.length]);

  return (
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
        borderTop: 1,
        borderColor: "divider",
        pt: 1.5,
      }}
    >
      {moves.map((san, i) => {
        const latest = i === moves.length - 1;
        return [
          i % 2 === 0 && (
            <Typography
              key={`n${i}`}
              fontSize="0.85rem"
              color="text.secondary"
              py={0.4}
            >
              {i / 2 + 1}.
            </Typography>
          ),
          <Box key={i}>
            <Typography
              component="span"
              fontSize="0.9rem"
              sx={{
                display: "inline-block",
                px: 1,
                py: 0.3,
                borderRadius: 1.5,
                transition: "background-color 200ms",
                bgcolor: latest ? "action.selected" : "transparent",
                fontWeight: latest ? 600 : 400,
              }}
            >
              {san}
            </Typography>
          </Box>,
        ];
      })}
    </Box>
  );
}
