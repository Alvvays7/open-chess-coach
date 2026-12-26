import { Grid2 as Grid, Stack } from "@mui/material";
import { ReactNode } from "react";

// The card beside the board (below it on a phone).
export default function PlayPanel({ children }: { children: ReactNode }) {
  return (
    <Grid
      size={{ xs: 12, md: "grow" }}
      marginTop={{ xs: 0, md: "2.5em" }}
      padding={{ xs: 1.5, md: 3 }}
      border={1}
      borderColor="divider"
      borderRadius={3}
      sx={{ backgroundColor: "background.paper" }}
      style={{ maxWidth: 480 }}
    >
      <Stack spacing={3}>{children}</Stack>
    </Grid>
  );
}
