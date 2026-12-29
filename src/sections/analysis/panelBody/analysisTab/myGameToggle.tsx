import { Button, Stack, Typography } from "@mui/material";
import { useMyGame } from "../../hooks/useMyGame";

// Asked under the coach's summary until the game is counted. Taking it back
// is in the More menu.
export default function MyGameToggle() {
  const mine = useMyGame();
  if (!mine || mine.countedAs) return null;

  return (
    <Stack
      direction="row"
      alignItems="center"
      gap={0.75}
      flexWrap="wrap"
      mt={1.25}
    >
      <Typography fontSize="0.875rem" color="text.secondary">
        {mine.againstCoach
          ? "A game against your coach. It doesn't count in your stats."
          : mine.noRoom
            ? "This browser wouldn't save this game to your coach stats. Its storage may be full, or this is a private window. Try again?"
            : mine.knownSide
              ? "Add this game to your coach stats?"
              : "Your game? Add it to your coach stats."}
      </Typography>
      {!mine.againstCoach &&
        mine.choices.map(({ side, label }) => (
          <Button
            key={side}
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => mine.include(side)}
            sx={{ fontSize: "0.8rem", py: 0.5, px: 1.25, minWidth: 0 }}
          >
            <Typography
              component="span"
              fontSize="inherit"
              noWrap
              maxWidth={160}
            >
              {label}
            </Typography>
          </Button>
        ))}
    </Stack>
  );
}
