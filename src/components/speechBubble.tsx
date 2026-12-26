// The bubble the coach talks in, next to his portrait.
import { Box, BoxProps } from "@mui/material";

interface Props {
  children: BoxProps["children"];
  p?: number;
  "aria-live"?: BoxProps["aria-live"];
}

export default function SpeechBubble({ p = 1.5, ...props }: Props) {
  return (
    <Box
      sx={{
        position: "relative",
        flex: 1,
        minWidth: 0,
        p,
        borderRadius: "16px",
        borderTopLeftRadius: "4px",
        bgcolor: "action.hover",
        border: 1,
        borderColor: "divider",
      }}
      {...props}
    />
  );
}
