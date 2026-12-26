// How the game went, once it's over.
import { Box, Stack, Typography } from "@mui/material";
import Image from "next/image";
import { asset } from "@/lib/asset";
import { summarize } from "@/lib/coachSummary";
import { COACH_NAME } from "@/lib/playCoach";
import { resultLabel } from "@/sections/play/gameResult";
import { MoveClassification } from "@/types/enums";
import { useCoachGame } from "./useCoachGame";

interface Props {
  coach: ReturnType<typeof useCoachGame>;
}

export const Result = ({ coach: { game, match } }: Props) =>
  match && (
    <Typography component="h2" fontSize="1.15rem" fontWeight={600}>
      {resultLabel(game, match.you, COACH_NAME)}
    </Typography>
  );

export default function GameSummary({ coach }: Props) {
  const { game, match, toPractice } = coach;
  if (!match) return null;
  const { rated, good, mistakes, best } = summarize(game, match);

  return (
    <Stack spacing={2} sx={{ animation: "occRise 320ms ease-out" }}>
      {rated > 0 && (
        <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
          <Tile value={`${good} of ${rated}`} label="Good moves" />
          <Tile
            value={mistakes}
            label={mistakes === 1 ? "Mistake" : "Mistakes"}
          />
          <Tile value={match.tookBack ?? 0} label="Taken back" />
        </Box>
      )}

      {best && (
        <Stack direction="row" spacing={1} alignItems="center">
          <Image
            src={asset(`icons/${best.rating}.png`)}
            alt=""
            width={20}
            height={20}
          />
          <Typography fontSize="0.95rem">
            <b>{best.label}</b>{" "}
            {best.rating === MoveClassification.Splendid
              ? "was brilliant."
              : "was a great find."}
          </Typography>
        </Stack>
      )}

      {toPractice > 0 && (
        <Typography fontSize="0.9rem" color="text.secondary">
          {toPractice === 1
            ? "One mistake is saved in Practice, so you can try it again."
            : `${toPractice} mistakes are saved in Practice, so you can try them again.`}
        </Typography>
      )}
    </Stack>
  );
}

const Tile = ({ value, label }: { value: string | number; label: string }) => (
  <Box bgcolor="action.hover" borderRadius={2} px={1.5} py={1.25}>
    <Typography fontSize="1.15rem" fontWeight={600} noWrap>
      {value}
    </Typography>
    <Typography fontSize="0.8rem" color="text.secondary" noWrap>
      {label}
    </Typography>
  </Box>
);
