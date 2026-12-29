import { Color } from "@/types/enums";
import { Player } from "@/types/game";
import { Box, Avatar, Grid2 as Grid, Stack, Typography } from "@mui/material";
import visuallyHidden from "@mui/utils/visuallyHidden";
import CapturedPieces from "./capturedPieces";
import { PrimitiveAtom, useAtomValue } from "jotai";
import { Chess } from "chess.js";
import { useMemo } from "react";
import { getPaddedNumber } from "@/lib/helpers";
import { useCountUp } from "@/hooks/useCountUp";

export interface Props {
  player: Player;
  color: Color;
  gameAtom: PrimitiveAtom<Chess>;
  accuracy?: number;
  slim?: boolean; // one thin line
}

export default function PlayerHeader({
  color,
  player,
  gameAtom,
  accuracy,
  slim = false,
}: Props) {
  const avatarSize = slim ? 24 : 40;
  const game = useAtomValue(gameAtom);

  const gameFen = game.fen();

  const clock = useMemo(() => {
    const turn = game.turn();

    if (turn === color) {
      const history = game.history({ verbose: true });
      const previousFen = history.at(-1)?.before;

      const comment = game
        .getComments()
        .find(({ fen }) => fen === previousFen)?.comment;

      return getClock(comment);
    }

    const comment = game.getComment();
    return getClock(comment);
  }, [game, color]);

  return (
    <Grid
      container
      justifyContent="space-between"
      alignItems="center"
      wrap="nowrap"
      columnGap={1}
      size={12}
      minHeight={slim ? 26 : undefined}
    >
      <Stack direction="row" alignItems="center" minWidth={0} flex={1}>
        <Avatar
          src={player.avatarUrl}
          alt={player.name}
          variant="circular"
          sx={{
            width: avatarSize,
            height: avatarSize,
            fontSize: slim ? "0.8rem" : undefined,
            backgroundColor: color === Color.White ? "#FFFFFF" : "#262624",
            color: color === Color.White ? "#262624" : "#FFFFFF",
            border: 1,
            borderColor: "divider",
          }}
        >
          {player.name[0].toUpperCase()}
        </Avatar>

        <Stack
          marginLeft={1}
          minWidth={0}
          direction={slim ? "row" : "column"}
          alignItems={slim ? "center" : undefined}
          columnGap={1}
        >
          <Typography
            fontSize="0.875rem"
            noWrap
            sx={slim ? { flexShrink: 0, maxWidth: "6.5rem" } : undefined}
          >
            {player.name}
            {player.rating && (
              <Typography
                component="span"
                marginLeft={0.5}
                fontSize="0.875rem"
                fontWeight="200"
              >
                ({player.rating})
              </Typography>
            )}
          </Typography>

          <Box minWidth={0} overflow="hidden">
            <CapturedPieces fen={gameFen} color={color} />
          </Box>
        </Stack>
      </Stack>

      {accuracy !== undefined && (
        <Typography
          fontSize={slim ? "0.9rem" : "1.15rem"}
          fontWeight={650}
          whiteSpace="nowrap"
          sx={{ fontVariantNumeric: "tabular-nums" }}
        >
          <CountUp value={accuracy} />%
          {/* On a phone the word makes room for captured pieces and the clock
              once the game is under way. */}
          <Typography
            component="span"
            fontSize="0.8rem"
            color="text.secondary"
            ml={0.5}
            sx={slim && game.history().length > 0 ? visuallyHidden : undefined}
          >
            accuracy
          </Typography>
        </Typography>
      )}

      {clock && (
        <Typography
          align="center"
          sx={{
            backgroundColor: color === Color.White ? "#FFFFFF" : "#262624",
            color: color === Color.White ? "#262624" : "#FFFFFF",
          }}
          borderRadius="6px"
          paddingX={0.8}
          paddingY={slim ? 0 : 0.8}
          fontSize={slim ? "0.85rem" : undefined}
          border={1}
          borderColor="divider"
          width={slim ? "4.25rem" : "5rem"}
          flexShrink={0}
          textAlign="right"
        >
          {clock.hours ? `${clock.hours}:` : ""}
          {getPaddedNumber(clock.minutes)}:{getPaddedNumber(clock.seconds)}
          {clock.hours || clock.minutes || clock.seconds > 20
            ? ""
            : `.${clock.tenths}`}
        </Typography>
      )}
    </Grid>
  );
}

// The accuracy counts up when the review opens.
function CountUp({ value }: { value: number }) {
  return <>{useCountUp(value).toFixed(1)}</>;
}

const getClock = (comment: string | undefined) => {
  if (!comment) return undefined;

  const match = comment.match(/\[%clk (\d+):(\d+):(\d+)(?:\.(\d*))?\]/);
  if (!match) return undefined;

  return {
    hours: parseInt(match[1]),
    minutes: parseInt(match[2]),
    seconds: parseInt(match[3]),
    tenths: match[4] ? parseInt(match[4]) : 0,
  };
};
