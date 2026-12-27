// One game in a list: how it went, who you played, and a few small words.
// The whole row opens the game.
import { Result } from "@/lib/coachHistory";
import { Icon } from "@iconify/react";
import { Box, ButtonBase, Typography } from "@mui/material";
import NextLink from "next/link";

const RESULT_STYLE = {
  win: { label: "W", color: "#5B8A3C" },
  loss: { label: "L", color: "#C0504D" },
  draw: { label: "D", color: "#8A8A85" },
};

interface Props {
  result?: Result; // unknown for unfinished and other people's games
  title: string;
  rating?: number;
  details: string;
  reviewed?: boolean;
  href?: string;
  onClick?: () => void;
}

export default function GameRow({
  result,
  title,
  rating,
  details,
  reviewed,
  href,
  onClick,
}: Props) {
  return (
    <ButtonBase
      {...(href ? { component: NextLink, href } : { onClick })}
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: 1.25,
        px: 1,
        py: 0.9,
        flex: 1,
        minWidth: 0,
        width: "100%",
        borderRadius: "8px",
        textAlign: "left",
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      <Box
        role={result ? "img" : undefined}
        aria-label={result}
        aria-hidden={!result}
        sx={{
          width: 22,
          height: 22,
          borderRadius: "6px",
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          fontSize: "0.72rem",
          fontWeight: 700,
          color: result ? "#fff" : "text.secondary",
          bgcolor: result ? RESULT_STYLE[result].color : "action.hover",
        }}
      >
        {result ? (
          RESULT_STYLE[result].label
        ) : (
          <Icon icon="mdi:chess-pawn" height={14} />
        )}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontSize="0.88rem" noWrap>
          {title}
          {rating ? (
            <Typography
              component="span"
              fontSize="0.8rem"
              color="text.secondary"
            >
              {" "}
              ({rating})
            </Typography>
          ) : null}
        </Typography>
        <Typography fontSize="0.75rem" color="text.secondary" noWrap>
          {details}
        </Typography>
      </Box>
      {reviewed && (
        <Typography
          fontSize="0.75rem"
          color="text.secondary"
          sx={{ display: "flex", alignItems: "center", gap: 0.4 }}
        >
          <Icon icon="mdi:check" /> Reviewed
        </Typography>
      )}
      <Icon icon="mdi:chevron-right" />
    </ButtonBase>
  );
}
