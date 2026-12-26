// What you can do during and after a game.
import { Button, Stack, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { COACH_NAME } from "@/lib/playCoach";
import { resultLabel, useOpenReview } from "@/sections/play/gameResult";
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

  if (stopped)
    return (
      <Stack direction="row" spacing={1} key="stopped" sx={APPEAR}>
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

  if (playing) {
    const status = !coach.ready
      ? tooLong
        ? "Still loading. A slow connection can take a while."
        : "Getting ready…"
      : yourTurn
        ? "Your move"
        : tooLong
          ? "I got stuck. Reload the page: your game is saved."
          : "Thinking…";
    const waiting = !yourTurn || !coach.ready;
    return (
      <Stack direction="row" alignItems="center" spacing={0.5} minHeight={40}>
        <Typography
          fontSize="0.9rem"
          fontWeight={waiting ? 400 : 600}
          color={waiting ? "text.secondary" : "text.primary"}
          sx={{
            flex: 1,
            transition: "color 200ms",
            animation:
              waiting && !tooLong
                ? "occShimmer 1.4s ease-in-out infinite"
                : undefined,
          }}
        >
          {status}
        </Typography>
        <Button
          size="small"
          color="inherit"
          disabled={!coach.canTakeBack}
          onClick={coach.takeBack}
          startIcon={<Icon icon="mdi:undo" />}
        >
          Take back
        </Button>
        <ResignButton onResign={coach.resign} />
      </Stack>
    );
  }

  return (
    <Stack spacing={1.25} key="over" sx={APPEAR}>
      <Typography fontWeight={600} textAlign="center">
        {resultLabel(game, match.you, COACH_NAME)}
      </Typography>
      <Stack direction="row" spacing={1}>
        {game.history().length > 0 && (
          <Button
            variant="contained"
            fullWidth
            onClick={async () => {
              await openReview(game, match.you);
              coach.leave(); // it's in your saved games now
            }}
          >
            Review this game
          </Button>
        )}
        <Button variant="outlined" fullWidth onClick={coach.leave}>
          Play again
        </Button>
      </Stack>
    </Stack>
  );
}

const APPEAR = { animation: "occRise 220ms ease-out", minHeight: 40 };

// Asks once more, so a stray tap doesn't end the game.
function ResignButton({ onResign }: { onResign: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <Button
      size="small"
      color={asking ? "error" : "inherit"}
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
