// Beside the board during a game: what the coach says, and what you can do.
import { Button, Stack, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import CoachAvatar from "@/components/coachAvatar";
import SpeechBubble from "@/components/speechBubble";
import { asset } from "@/lib/asset";
import { COACH_NAME } from "@/lib/playCoach";
import { resultLabel, useOpenReview } from "@/sections/play/gameResult";
import { useCoachGame } from "./useCoachGame";

// Longer than any normal wait.
const TOO_LONG_MS = 25_000;

export default function LiveGame({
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
  const { talk } = match;

  const status = !coach.ready
    ? tooLong
      ? "Still loading. A slow connection can take a while."
      : "Your coach is getting ready…"
    : yourTurn
      ? "Your move"
      : tooLong
        ? "Your coach got stuck. Reload the page: your game is saved."
        : "Your coach is thinking…";

  return (
    // On a phone the buttons sit right under the board, so they and the board
    // stay put however much the coach has to say.
    <Stack
      direction={{ xs: "column-reverse", md: "column" }}
      gap={{ xs: 1.25, md: 2 }}
    >
      <Stack direction="row" spacing={1.25} alignItems="flex-start">
        <CoachAvatar
          mood={talk.mood}
          meme={talk.meme}
          size={72}
          bounceKey={talk.title}
        />
        <SpeechBubble aria-live="polite">
          <Stack
            key={`${talk.title}|${talk.text}`}
            spacing={0.5}
            sx={{ minHeight: { md: 88 }, animation: "occFade 220ms ease-out" }}
          >
            <Stack direction="row" alignItems="center" spacing={0.75}>
              {talk.icon && (
                <Image
                  src={asset(`icons/${talk.icon}.png`)}
                  alt=""
                  width={18}
                  height={18}
                />
              )}
              <Typography fontWeight={600} fontSize="0.93rem">
                {talk.title}
              </Typography>
            </Stack>
            {talk.text && (
              <Typography fontSize="0.9rem" color="text.secondary">
                {talk.text}
              </Typography>
            )}
            {talk.note && (
              <Typography
                fontSize="0.9rem"
                fontWeight={500}
                sx={{ animation: "occFade 220ms ease-out" }}
              >
                {talk.note}
              </Typography>
            )}
          </Stack>
        </SpeechBubble>
      </Stack>

      {stopped ? (
        <Stack direction="row" spacing={1}>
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
      ) : playing ? (
        <Stack direction="row" alignItems="center" spacing={0.5} minHeight={37}>
          <Typography
            fontSize="0.85rem"
            color={yourTurn ? "text.primary" : "text.secondary"}
            sx={{ flex: 1 }}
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
      ) : (
        <Stack spacing={1.25}>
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
      )}
    </Stack>
  );
}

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
