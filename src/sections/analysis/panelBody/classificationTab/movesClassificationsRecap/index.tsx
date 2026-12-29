import { usePlayersData } from "@/hooks/usePlayersData";
import { Grid2 as Grid, Typography } from "@mui/material";
import { gameAtom, gameEvalAtom } from "../../../states";
import { MoveClassification } from "@/types/enums";
import ClassificationRow from "./classificationRow";
import { useAtomValue } from "jotai";
import { useGameScore } from "../../../hooks/useGameScore";

export default function MovesClassificationsRecap() {
  const { white, black } = usePlayersData(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);

  const rating = useGameScore()?.rating;

  if (!gameEval?.positions.length) return null;

  return (
    <Grid
      container
      justifyContent="center"
      alignItems="center"
      rowGap={0.75}
      sx={{ position: "sticky", top: 0 }}
      size={6}
    >
      <Grid
        container
        alignItems="center"
        justifyContent="space-evenly"
        wrap="nowrap"
        size={12}
      >
        <Typography flex={1} align="center" noWrap fontSize="0.875rem">
          {white.name}
        </Typography>

        <Typography width="7rem" />

        <Typography flex={1} align="center" noWrap fontSize="0.875rem">
          {black.name}
        </Typography>
      </Grid>

      {(rating?.white || rating?.black) && (
        <Grid
          container
          alignItems="center"
          justifyContent="space-evenly"
          wrap="nowrap"
          size={12}
        >
          <Typography flex={1} align="center" fontSize="0.875rem">
            {rating.white ? Math.round(rating.white) : "–"}
          </Typography>
          <Typography width="7rem" fontSize="0.875rem">
            Plays like
          </Typography>
          <Typography flex={1} align="center" fontSize="0.875rem">
            {rating.black ? Math.round(rating.black) : "–"}
          </Typography>
        </Grid>
      )}

      {sortedMoveClassfications.map((classification) => (
        <ClassificationRow
          key={classification}
          classification={classification}
        />
      ))}
    </Grid>
  );
}

export const sortedMoveClassfications = [
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Best,
  MoveClassification.Excellent,
  MoveClassification.Okay,
  MoveClassification.Opening,
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];
