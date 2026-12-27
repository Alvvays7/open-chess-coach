// The coach and what he's saying: one bubble about your move, and one about his.
import { Box, Stack, Typography } from "@mui/material";
import Image from "next/image";
import { ReactNode } from "react";
import CoachAvatar from "@/components/coachAvatar";
import CoachVoice from "@/components/coachVoice";
import SpeechBubble from "@/components/speechBubble";
import { asset } from "@/lib/asset";
import { CoachTalk } from "./states";

// The words flow in one after another, as if he's speaking.
const WORD_MS = 30;

interface Props {
  talk: CoachTalk;
  caption?: string; // a few small words under his face
  turn?: number; // your moves so far: when you move, his voice stops
  quiet?: boolean; // words that will be gone in a moment aren't read
  children?: ReactNode; // your answers, right under his words
}

export default function CoachSays({
  talk,
  caption,
  turn,
  quiet,
  children,
}: Props) {
  return (
    // Room for two bubbles, so nothing below moves when he talks.
    <Stack
      direction="row"
      spacing={1.5}
      alignItems="flex-start"
      width="100%"
      minHeight={{ xs: 128, md: 140 }}
    >
      <Stack spacing={0.75} alignItems="center">
        <CoachAvatar mood={talk.mood} meme={talk.meme} size={76} />
        {caption && (
          <Typography variant="caption" color="text.secondary">
            {caption}
          </Typography>
        )}
        <CoachVoice lines={quiet ? [] : [talk.text, talk.note]} turn={turn} />
      </Stack>
      <Stack spacing={1.25} flex={1} minWidth={0}>
        <Stack spacing={0.75} alignItems="flex-start" aria-live="polite">
          <Bubble key={talk.text} text={talk.text} icon={talk.icon} />
          {talk.note && <Bubble key={talk.note} text={talk.note} />}
        </Stack>
        {children}
      </Stack>
    </Stack>
  );
}

const Bubble = ({ text, icon }: { text: string; icon?: string }) => (
  <Box sx={{ animation: "occRise 220ms ease-out" }}>
    <SpeechBubble fit p={1.25}>
      <Typography
        px={0.5}
        fontSize={{ xs: "0.92rem", md: "1rem" }}
        lineHeight={1.4}
      >
        {icon && (
          <Image
            src={asset(`icons/${icon}.png`)}
            alt=""
            width={18}
            height={18}
            style={{ verticalAlign: "-4px", marginRight: 7 }}
          />
        )}
        {text.split(" ").map((word, i) => (
          <Box
            key={i}
            component="span"
            sx={{ animation: "occFade 200ms ease-out backwards" }}
            style={{ animationDelay: `${i * WORD_MS}ms` }}
          >
            {word}{" "}
          </Box>
        ))}
      </Typography>
    </SpeechBubble>
  </Box>
);
