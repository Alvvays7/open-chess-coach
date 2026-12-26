// The coach and what he's saying.
import { Box, Stack, Typography } from "@mui/material";
import Image from "next/image";
import { ReactNode } from "react";
import CoachAvatar from "@/components/coachAvatar";
import SpeechBubble from "@/components/speechBubble";
import { asset } from "@/lib/asset";
import { CoachTalk } from "./states";

export default function CoachSays({ talk }: { talk: CoachTalk }) {
  return (
    // Room for the usual three lines, so nothing below moves when he talks.
    <Stack
      direction="row"
      spacing={1.5}
      alignItems="flex-start"
      width="100%"
      minHeight={{ xs: 100, md: 116 }}
    >
      <CoachAvatar mood={talk.mood} meme={talk.meme} size={76} />
      <SpeechBubble fit aria-live="polite">
        <Stack spacing={0.75} px={0.5}>
          <Line key={talk.text}>
            {talk.icon && (
              <Image
                src={asset(`icons/${talk.icon}.png`)}
                alt=""
                width={18}
                height={18}
                style={{ verticalAlign: "-4px", marginRight: 7 }}
              />
            )}
            {talk.text}
          </Line>
          {talk.note && <Line key={talk.note}>{talk.note}</Line>}
        </Stack>
      </SpeechBubble>
    </Stack>
  );
}

const Line = ({ children }: { children: ReactNode }) => (
  <Box sx={{ animation: "occRise 260ms ease-out" }}>
    <Typography fontSize={{ xs: "0.92rem", md: "1rem" }} lineHeight={1.45}>
      {children}
    </Typography>
  </Box>
);
