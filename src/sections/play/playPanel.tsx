import { Grid2 as Grid, Stack } from "@mui/material";
import { ReactNode } from "react";

// The card beside the board (below it on a phone).
interface Props {
  children: ReactNode;
  height?: number | "auto"; // as tall as the board next to it, or as its words
}

export default function PlayPanel({ children, height }: Props) {
  return (
    <Grid
      size={{ xs: 12, md: "grow" }}
      marginTop={{ xs: 0, md: height ? "52px" : "2.5em" }}
      padding={{ xs: 1.5, md: 3 }}
      border={1}
      borderColor="divider"
      borderRadius="14px"
      sx={{ backgroundColor: "background.paper" }}
      style={{ maxWidth: 480, height }}
    >
      <Stack spacing={3} height="100%">
        {children}
      </Stack>
    </Grid>
  );
}
