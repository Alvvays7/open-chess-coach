import { useAtomValue } from "jotai";
import { Skeleton, Typography } from "@mui/material";
import { currentPositionAtom } from "../../states";

export default function Opening() {
  const position = useAtomValue(currentPositionAtom);

  const lastMove = position?.lastMove;
  if (!lastMove) return null;

  const opening = position?.eval?.opening || position.opening;

  if (!opening) {
    return (
      <Skeleton variant="rounded" animation="wave" width="12em" height={16} />
    );
  }

  return (
    <Typography fontSize="0.8rem" color="text.secondary">
      {opening}
    </Typography>
  );
}
