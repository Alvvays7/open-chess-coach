// The two ways to open a game: one of your recent ones, or a pasted one.
// Usernames come first; pasting is one click away.
import { Icon } from "@iconify/react";
import {
  Box,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { Chess } from "chess.js";
import { useState } from "react";
import MyGames from "./myGames";
import PgnDropBox from "./pgnDropBox";

interface Props {
  onGame: (game: Chess, whiteAtBottom?: boolean) => Promise<unknown> | unknown;
  start?: "mine" | "paste";
  flat?: boolean; // no cards: it's already inside a window
  quiet?: boolean; // the page has a more important button
}

export function PgnHelp() {
  return (
    <Typography
      variant="body2"
      color="text.secondary"
      sx={{ mt: 1.25, px: 0.5, lineHeight: 1.6 }}
    >
      <b>Where&apos;s my PGN?</b> On Chess.com open the game, then Share → PGN →
      Copy. On Lichess open the game, then Share &amp; export → PGN, or just
      paste the game&apos;s link.
    </Typography>
  );
}

export default function PickGame({
  onGame,
  start = "mine",
  flat,
  quiet,
}: Props) {
  const [way, setWay] = useState(start);

  return (
    <>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={way}
        onChange={(_, v) => v && setWay(v)}
        aria-label="How to load a game"
        sx={{
          mb: 1.5,
          "& .MuiToggleButton-root": {
            textTransform: "none",
            px: 1.75,
            gap: 0.75,
            fontSize: "0.875rem",
          },
        }}
      >
        <ToggleButton value="mine">
          <Icon icon="mdi:account-outline" height={17} />
          My recent games
        </ToggleButton>
        <ToggleButton value="paste">
          <Icon icon="mdi:content-paste" height={16} />
          Paste a game
        </ToggleButton>
      </ToggleButtonGroup>

      <Box sx={{ width: "100%", textAlign: "left" }}>
        {way === "mine" ? (
          <MyGames flat={flat} quiet={quiet} onPick={onGame} />
        ) : (
          <>
            <PgnDropBox hideHeader flat={flat} onGame={onGame} />
            <PgnHelp />
          </>
        )}
      </Box>
    </>
  );
}
