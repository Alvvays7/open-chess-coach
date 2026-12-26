import { Box, Stack, Typography } from "@mui/material";
import { useAtomValue } from "jotai";
import { gameAtom, gameEvalAtom } from "../../states";
import { usePlayersData } from "@/hooks/usePlayersData";
import { MoveClassification } from "@/types/enums";
import { startsFromSetup } from "@/lib/chess";
import { useCountUp } from "@/hooks/useCountUp";

// A rating guess needs real decisions: book and forced moves don't count.
const MIN_MOVES_FOR_RATING = 10;

// The headline result of a review: accuracy per player, then game rating.
export default function GameScore() {
  const gameEval = useAtomValue(gameEvalAtom);
  const game = useAtomValue(gameAtom);
  const { white, black } = usePlayersData(gameAtom);
  if (!gameEval) return null;

  // No rating guess for a set-up position: an easy endgame drill would
  // read "plays like 3000".
  const setup = startsFromSetup(game);
  // Moves each side actually had to think about.
  const thought = { w: 0, b: 0 };
  gameEval.positions.forEach((p, ply) => {
    if (ply === 0) return;
    const c = p.moveClassification;
    if (c === MoveClassification.Opening || c === MoveClassification.Forced)
      return;
    thought[ply % 2 === 1 ? "w" : "b"]++;
  });

  const sides = [
    {
      key: "w",
      name: white.name,
      accuracy: gameEval.accuracy.white,
      rating:
        !setup && thought.w >= MIN_MOVES_FOR_RATING
          ? gameEval.estimatedElo?.white
          : undefined,
      dot: "#FFFFFF",
    },
    {
      key: "b",
      name: black.name,
      accuracy: gameEval.accuracy.black,
      rating:
        !setup && thought.b >= MIN_MOVES_FOR_RATING
          ? gameEval.estimatedElo?.black
          : undefined,
      dot: "#262624",
    },
  ];

  return (
    <Box
      sx={{
        width: "100%",
        display: "grid",
        gridTemplateColumns: "1fr 1px 1fr",
        alignItems: "stretch",
        borderRadius: "12px",
        bgcolor: "action.hover",
      }}
    >
      {sides.map((side, i) => (
        <Box key={side.key} sx={{ display: "contents" }}>
          {i === 1 && <Box sx={{ bgcolor: "divider", my: 1.5 }} />}
          <Stack alignItems="center" sx={{ px: 1.5, py: 1.75, minWidth: 0 }}>
            <Stack
              direction="row"
              alignItems="center"
              spacing={0.75}
              sx={{ maxWidth: "100%" }}
            >
              <Box
                sx={{
                  width: 10,
                  height: 10,
                  flexShrink: 0,
                  borderRadius: "50%",
                  bgcolor: side.dot,
                  border: 1,
                  borderColor: "text.secondary",
                }}
              />
              <Typography noWrap fontSize="0.8rem" color="text.secondary">
                {side.name}
              </Typography>
            </Stack>
            <Typography
              sx={{
                fontSize: "1.9rem",
                fontWeight: 650,
                letterSpacing: "-0.03em",
                lineHeight: 1.15,
                mt: 0.5,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <CountUp value={side.accuracy} />
              <Typography
                component="span"
                sx={{ fontSize: "1rem", fontWeight: 500, ml: 0.25 }}
                color="text.secondary"
              >
                %
              </Typography>
            </Typography>
            <Typography fontSize="0.75rem" color="text.secondary">
              accuracy
              {side.rating !== undefined &&
                ` · plays like ${Math.round(side.rating)}`}
            </Typography>
          </Stack>
        </Box>
      ))}
    </Box>
  );
}

// The accuracy counts up when the review opens.
function CountUp({ value }: { value: number }) {
  return <>{useCountUp(value).toFixed(1)}</>;
}
