import { Box, Grid2 as Grid, Typography } from "@mui/material";
import { PrimitiveAtom, atom, useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import { getEvaluationBarValue } from "@/lib/chess";
import { Color } from "@/types/enums";
import { CurrentPosition } from "@/types/eval";

interface Props {
  height: number;
  boardOrientation?: Color;
  currentPositionAtom?: PrimitiveAtom<CurrentPosition>;
}

export default function EvaluationBar({
  height,
  boardOrientation,
  currentPositionAtom = atom({}),
}: Props) {
  const [evalBar, setEvalBar] = useState({
    whiteBarPercentage: 50,
    label: "0.0",
  });
  const position = useAtomValue(currentPositionAtom);

  useEffect(() => {
    const bestLine = position?.eval?.lines[0];
    if (!position.eval || !bestLine) return;
    // Too early to trust, unless there's no move left: then the game is over.
    if (bestLine.depth < 6 && bestLine.pv.length) return;

    const evalBar = getEvaluationBarValue(position.eval);
    setEvalBar(evalBar);
  }, [position]);

  return (
    <Grid
      container
      data-testid="evaluation-bar"
      justifyContent="center"
      alignItems="center"
      width={{ xs: "1.6rem", sm: "2rem" }}
      height={height}
      border={1}
      borderColor="divider"
      borderRadius={{ xs: "3px", sm: "5px" }}
    >
      <Box
        sx={{
          backgroundColor:
            boardOrientation === Color.White ? "#262624" : "white",
          transition: "height 300ms ease-out",
        }}
        height={`${
          boardOrientation === Color.White
            ? 100 - evalBar.whiteBarPercentage
            : evalBar.whiteBarPercentage
        }%`}
        width="100%"
        borderRadius={
          evalBar.whiteBarPercentage === 100
            ? { xs: "3px", sm: "5px" }
            : { xs: "3px 3px 0 0", sm: "5px 5px 0 0" }
        }
      >
        <Typography
          color={boardOrientation === Color.White ? "#FFFFFF" : "#262624"}
          textAlign="center"
          width="100%"
          fontSize={{ xs: "0.875rem", sm: "1rem" }}
        >
          {(evalBar.whiteBarPercentage < 50 &&
            boardOrientation === Color.White) ||
          (evalBar.whiteBarPercentage >= 50 && boardOrientation === Color.Black)
            ? evalBar.label
            : ""}
        </Typography>
      </Box>

      <Box
        sx={{
          backgroundColor:
            boardOrientation === Color.White ? "white" : "#262624",
          transition: "height 300ms ease-out",
        }}
        height={`${
          boardOrientation === Color.White
            ? evalBar.whiteBarPercentage
            : 100 - evalBar.whiteBarPercentage
        }%`}
        width="100%"
        display="flex"
        alignItems="flex-end"
        borderRadius={
          evalBar.whiteBarPercentage === 100
            ? { xs: "3px", sm: "5px" }
            : { xs: "0 0 3px 3px", sm: "0 0 5px 5px" }
        }
      >
        <Typography
          color={boardOrientation === Color.White ? "#262624" : "#FFFFFF"}
          textAlign="center"
          width="100%"
          fontSize={{ xs: "0.875rem", sm: "1rem" }}
        >
          {(evalBar.whiteBarPercentage >= 50 &&
            boardOrientation === Color.White) ||
          (evalBar.whiteBarPercentage < 50 && boardOrientation === Color.Black)
            ? evalBar.label
            : ""}
        </Typography>
      </Box>
    </Grid>
  );
}
