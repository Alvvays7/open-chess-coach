// A titled card, named after its title for screen readers.
import { Paper, Stack, Typography } from "@mui/material";
import { ReactNode, useId } from "react";

interface Props {
  title: string;
  action?: ReactNode; // a link or button across from the title
  children: ReactNode;
}

export default function Card({ title, action, children }: Props) {
  const id = useId();
  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, borderRadius: "14px" }}
      component="section"
      aria-labelledby={id}
    >
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        gap={1}
        mb={1}
      >
        <Typography variant="subtitle1" id={id}>
          {title}
        </Typography>
        {action}
      </Stack>
      {children}
    </Paper>
  );
}
