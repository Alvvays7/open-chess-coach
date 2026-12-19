import { asset } from "@/lib/asset";
import { Skeleton, Stack } from "@mui/material";
import { useAtomValue } from "jotai";
import { boardAtom, currentPositionAtom } from "../../states";
import { useMemo } from "react";
import { moveLineUciToSan } from "@/lib/chess";
import { MoveClassification } from "@/types/enums";
import Image from "next/image";
import PrettyMoveSan from "@/components/prettyMoveSan";

export default function MoveInfo() {
  const position = useAtomValue(currentPositionAtom);
  const board = useAtomValue(boardAtom);

  const bestMove = position?.lastEval?.bestMove;

  const bestMoveSan = useMemo(() => {
    if (!bestMove) return undefined;

    const lastPosition = board.history({ verbose: true }).at(-1)?.before;
    if (!lastPosition) return undefined;

    return moveLineUciToSan(lastPosition)(bestMove);
  }, [bestMove, board]);

  if (board.history().length === 0) return null;

  if (!bestMoveSan) {
    return <Skeleton variant="rounded" animation="wave" height={44} />;
  }

  const moveClassification = position.eval?.moveClassification;

  const showBestMoveLabel =
    moveClassification !== MoveClassification.Best &&
    moveClassification !== MoveClassification.Opening &&
    moveClassification !== MoveClassification.Forced &&
    moveClassification !== MoveClassification.Splendid &&
    moveClassification !== MoveClassification.Perfect;

  return (
    <Stack
      direction="row"
      alignItems="center"
      spacing={1.25}
      sx={{
        px: 1.5,
        py: 1.1,
        borderRadius: "10px",
        bgcolor: "action.hover",
      }}
    >
      {moveClassification && (
        <Image
          src={asset(`icons/${moveClassification}.png`)}
          alt={moveClassification}
          width={22}
          height={22}
        />
      )}
      <Stack sx={{ minWidth: 0 }}>
        {moveClassification && (
          <PrettyMoveSan
            typographyProps={{ fontSize: "0.92rem", fontWeight: 600 }}
            san={position.lastMove?.san ?? ""}
            color={position.lastMove?.color ?? "w"}
            additionalText={
              " is " + moveClassificationLabels[moveClassification]
            }
          />
        )}
        {showBestMoveLabel && (
          <PrettyMoveSan
            typographyProps={{ fontSize: "0.82rem", color: "text.secondary" }}
            san={bestMoveSan}
            color={position.lastMove?.color ?? "w"}
            additionalText=" was best"
          />
        )}
      </Stack>
    </Stack>
  );
}

export const moveClassificationLabels: Record<MoveClassification, string> = {
  [MoveClassification.Opening]: "an opening move",
  [MoveClassification.Forced]: "forced",
  [MoveClassification.Splendid]: "brilliant !!",
  [MoveClassification.Perfect]: "the only good move",
  [MoveClassification.Best]: "the best move",
  [MoveClassification.Excellent]: "excellent",
  [MoveClassification.Okay]: "an okay move",
  [MoveClassification.Inaccuracy]: "an inaccuracy",
  [MoveClassification.Mistake]: "a mistake",
  [MoveClassification.Blunder]: "a blunder",
};
