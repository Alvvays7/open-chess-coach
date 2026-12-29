// The bubble the coach talks in, next to his portrait.
import { Box, BoxProps } from "@mui/material";

interface Props {
  children: BoxProps["children"];
  p?: number;
  fit?: boolean; // only as wide as the words
  "aria-live"?: BoxProps["aria-live"];
}

export default function SpeechBubble({ p = 1.5, fit, ...props }: Props) {
  return (
    <Box
      sx={{
        position: "relative",
        flex: fit ? "0 1 auto" : 1,
        minWidth: 0,
        overflowWrap: "anywhere", // long usernames
        p,
        borderRadius: "18px",
        borderTopLeftRadius: "5px",
        bgcolor: "action.hover",
      }}
      {...props}
    />
  );
}
