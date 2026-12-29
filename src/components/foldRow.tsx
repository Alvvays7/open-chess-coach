// A quiet row that opens when you want the details.
import { Icon } from "@iconify/react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Stack,
  Typography,
} from "@mui/material";
import { ReactNode } from "react";

interface Props {
  title: string;
  aside?: ReactNode; // a few small words next to the title
  heading?: "h2" | "h3";
  children: ReactNode;
}

export default function FoldRow({
  title,
  aside,
  heading = "h3",
  children,
}: Props) {
  return (
    <Accordion
      disableGutters
      elevation={0}
      slotProps={{
        heading: { component: heading },
        transition: { unmountOnExit: true },
      }}
      sx={{ bgcolor: "transparent" }}
    >
      <AccordionSummary
        expandIcon={<Icon icon="mdi:chevron-down" />}
        sx={{ px: 0 }}
      >
        <Stack
          direction="row"
          flexWrap="wrap"
          alignItems="baseline"
          columnGap={1}
        >
          <Typography component="span" fontWeight={600} fontSize="0.95rem">
            {title}
          </Typography>
          <Typography
            component="span"
            color="text.secondary"
            fontSize="0.875rem"
          >
            {aside}
          </Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}
