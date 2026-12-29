// What you can do during and after a game.
import { Box, Button, Stack, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { ENGINE_FAILED } from "@/constants";
import { useOpenReview } from "@/sections/play/gameResult";
import { useCoachGame } from "./useCoachGame";

// Longer than any normal wait.
const TOO_LONG_MS = 25_000;

export default function GameControls({
  coach,
}: {
  coach: ReturnType<typeof useCoachGame>;
}) {
  const { game, match, stopped, yourTurn, playing } = coach;
  const openReview = useOpenReview();
  const tooLong = useTooLong(
    !coach.ready ? "loading" : playing && !yourTurn && !stopped && "reply"
  );
  if (!match) return null;

  if (coach.elsewhere)
    return (
      <Button variant="contained" onClick={coach.playHere} sx={APPEAR}>
        Play here
      </Button>
    );

  if (playing) {
    const waiting = !coach.ready
      ? "Loading…"
      : !yourTurn && !stopped && "Thinking…";
    return (
      <Stack spacing={1}>
        {coach.failed ? (
          <Typography role="alert" fontSize="0.875rem">
            {ENGINE_FAILED} Your game is saved.
          </Typography>
        ) : (
          tooLong && (
            <Typography fontSize="0.875rem" color="text.secondary">
              {coach.ready
                ? "I got stuck. Reload the page: your game is saved."
                : "Still loading. A slow connection can take a while."}
            </Typography>
          )
        )}
        <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
          <Button
            variant="outlined"
            sx={SMALL}
            disabled={!coach.canTakeBack}
            onClick={coach.takeBack}
            startIcon={<Icon icon="mdi:undo" />}
          >
            Take back
          </Button>
          {coach.failed ? (
            <Button variant="contained" sx={SMALL} onClick={coach.retry}>
              Try again
            </Button>
          ) : (
            <Button
              variant="contained"
              sx={SMALL}
              disabled={!coach.canHint}
              onClick={coach.askHint}
              startIcon={!waiting && <Icon icon="mdi:lightbulb-on-outline" />}
            >
              {waiting || "Hint"}
            </Button>
          )}
          <ResignButton onResign={coach.resign} />
        </Box>
      </Stack>
    );
  }

  const practice = coach.toPractice > 0;
  const review = game.history().length > 0;
  return (
    <Box
      display="grid"
      gridAutoFlow="column"
      gridAutoColumns="1fr"
      gap={1}
      sx={APPEAR}
    >
      {practice && (
        <Button
          variant="contained"
          sx={SMALL}
          component={NextLink}
          href={`/practice?game=${coach.gameId}`}
          startIcon={<Icon icon="mdi:target" />}
        >
          Practice
        </Button>
      )}
      {review && (
        <Button
          variant={practice ? "outlined" : "contained"}
          sx={SMALL}
          onClick={async () => {
            await openReview(game, match.you);
            coach.leave(); // it's in your saved games now
          }}
        >
          Review
        </Button>
      )}
      <Button variant="outlined" sx={SMALL} onClick={coach.playAgain}>
        Play again
      </Button>
    </Box>
  );
}

// Your two choices when he stops the game.
export const StopChoices = ({
  coach,
}: {
  coach: ReturnType<typeof useCoachGame>;
}) => (
  <Stack direction="row" spacing={1} sx={APPEAR}>
    <Button
      variant="contained"
      fullWidth
      onClick={coach.takeBack}
      startIcon={<Icon icon="mdi:undo" />}
    >
      Take it back
    </Button>
    <Button variant="outlined" fullWidth onClick={coach.playOn}>
      Play on
    </Button>
  </Stack>
);

const SMALL = { px: 0.5, minHeight: 42, whiteSpace: "nowrap" };
const APPEAR = { animation: "occRise 220ms ease-out", minHeight: 40 };

// Asks once more, so a stray tap doesn't end the game.
function ResignButton({ onResign }: { onResign: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <Button
      variant="outlined"
      sx={SMALL}
      color={asking ? "error" : "primary"}
      startIcon={!asking && <Icon icon="mdi:flag-outline" />}
      onClick={() => (asking ? onResign() : setAsking(true))}
      onBlur={() => setAsking(false)}
    >
      {asking ? "Really resign?" : "Resign"}
    </Button>
  );
}

const useTooLong = (waitingFor: string | false) => {
  const [tooLong, setTooLong] = useState(false);
  useEffect(() => {
    if (!waitingFor) return;
    const timer = setTimeout(() => setTooLong(true), TOO_LONG_MS);
    return () => {
      clearTimeout(timer);
      setTooLong(false);
    };
  }, [waitingFor]);
  return tooLong;
};
