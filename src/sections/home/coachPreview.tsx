// A small, self-playing preview of the coach for the home page, so new
// visitors see what a review feels like before they load a game.
import { Box, Stack, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import CoachAvatar from "@/components/coachAvatar";
import { asset } from "@/lib/asset";
import { CoachMeme, CoachMood } from "@/lib/commentary";
import { MoveClassification } from "@/types/enums";
import MiniBoard from "./miniBoard";

interface Slide {
  icon: MoveClassification;
  // The position right after the move, and where the move went.
  fen: string;
  from: string;
  to: string;
  caption: string;
  title: string;
  text: string;
  mood: CoachMood;
  meme?: CoachMeme;
  chips: { label: string; icon: string; primary?: boolean }[];
}

// Written the way the coach really talks during a review.
const SLIDES: Slide[] = [
  {
    icon: MoveClassification.Mistake,
    fen: "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4",
    from: "f3",
    to: "e5",
    caption: "Falling for the Blackburne Shilling trap",
    title: "Nxe5 is a mistake",
    text: "That's a mistake. This loses a pawn after Qg5 Bxf7+ Kd8 O-O. Nxd4 was safer.",
    mood: "worried",
    meme: "facepalm",
    chips: [
      { label: "Retry", icon: "mdi:refresh", primary: true },
      { label: "Best move", icon: "mdi:lightbulb-on-outline" },
    ],
  },
  {
    icon: MoveClassification.Blunder,
    fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    from: "g8",
    to: "f6",
    caption: "Walking into Scholar's Mate",
    title: "Nf6 is a blunder",
    text: "A blunder by Black! This lets you force checkmate. Your chance: can you punish it?",
    mood: "happy",
    chips: [
      { label: "Punish it", icon: "mdi:sword", primary: true },
      { label: "Best reply", icon: "mdi:lightbulb-on-outline" },
    ],
  },
  {
    icon: MoveClassification.Splendid,
    fen: "1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16",
    from: "b3",
    to: "b8",
    caption: "Morphy's Opera Game, 1858",
    title: "Qb8+ is brilliant !!",
    text: "Brilliant! You give up material, and it pays off. Checkmate is coming next move.",
    mood: "excited",
    meme: "mindblown",
    chips: [
      { label: "Show the idea", icon: "mdi:creation-outline" },
      { label: "Next key moment", icon: "mdi:skip-next-outline" },
    ],
  },
];

const INTERVAL = 4500;

export default function CoachPreview() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((n) => (n + 1) % SLIDES.length), INTERVAL);
    return () => clearTimeout(t);
  }, [i, paused]);

  const s = SLIDES[i];

  return (
    <Box
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      sx={{
        width: "100%",
        maxWidth: 600,
        border: 1,
        borderColor: "divider",
        borderRadius: "14px",
        bgcolor: "background.paper",
        boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.04)",
        p: { xs: 1.5, sm: 2 },
      }}
    >
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{
          letterSpacing: "0.08em",
          lineHeight: 1,
          display: "block",
          mb: 1.5,
        }}
      >
        Your coach, during a review
      </Typography>

      <Box sx={{ width: "100%", maxWidth: 300, mx: "auto", mt: 2.5 }}>
        <MiniBoard
          fen={s.fen}
          from={s.from}
          to={s.to}
          classification={s.icon}
          label={`Chess board after ${s.title}`}
        />
        <Typography
          fontSize="0.75rem"
          color="text.secondary"
          textAlign="center"
          mt={0.75}
        >
          {s.caption}
        </Typography>
      </Box>

      <Stack direction="row" spacing={1.25} alignItems="flex-start" mt={2}>
        <CoachAvatar
          mood={s.mood}
          meme={s.meme}
          size={60}
          bounceKey={String(i)}
        />
        <Box
          aria-live="off"
          sx={{
            flex: 1,
            minWidth: 0,
            p: 1.5,
            borderRadius: "14px",
            borderTopLeftRadius: "4px",
            bgcolor: "action.hover",
            border: 1,
            borderColor: "divider",
          }}
        >
          {/* Every slide sits in the same grid cell, so the card is always as
              tall as the longest one and the page below never jumps. */}
          <Box sx={{ display: "grid" }}>
            {SLIDES.map((sl, n) => (
              <Box
                key={sl.title}
                aria-hidden={n !== i}
                sx={{
                  gridArea: "1 / 1",
                  visibility: n === i ? "visible" : "hidden",
                  opacity: n === i ? 1 : 0,
                  transform: n === i ? "none" : "translateY(3px)",
                  transition:
                    "opacity 260ms ease-out, transform 260ms ease-out",
                  "@media (prefers-reduced-motion: reduce)": {
                    transition: "none",
                  },
                }}
              >
                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={0.75}
                  mb={0.4}
                >
                  <Image
                    src={asset(`icons/${sl.icon}.png`)}
                    alt=""
                    width={18}
                    height={18}
                  />
                  <Typography fontWeight={600} fontSize="0.93rem">
                    {sl.title}
                  </Typography>
                </Stack>
                <Typography fontSize="0.9rem" color="text.secondary">
                  {sl.text}
                </Typography>
                {/* What the buttons look like; the real ones live in the review. */}
                <Stack
                  direction="row"
                  flexWrap="wrap"
                  gap={0.75}
                  mt={1.25}
                  aria-hidden
                >
                  {sl.chips.map((c) => (
                    <Box
                      key={c.label}
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.5,
                        py: 0.4,
                        px: 1.25,
                        borderRadius: 1,
                        fontSize: "0.8rem",
                        fontWeight: 500,
                        border: 1,
                        borderColor: c.primary ? "primary.main" : "divider",
                        bgcolor: c.primary ? "primary.main" : "transparent",
                        color: c.primary
                          ? "primary.contrastText"
                          : "text.primary",
                      }}
                    >
                      <Icon icon={c.icon} height={15} />
                      {c.label}
                    </Box>
                  ))}
                </Stack>
              </Box>
            ))}
          </Box>
        </Box>
      </Stack>

      <Stack direction="row" justifyContent="center" mt={1.5}>
        <Stack direction="row" spacing={0.5} role="tablist">
          {SLIDES.map((sl, n) => (
            <Box
              key={sl.title}
              component="button"
              role="tab"
              aria-selected={n === i}
              aria-label={`Example ${n + 1}: ${sl.title}`}
              onClick={() => setI(n)}
              sx={{
                width: n === i ? 18 : 8,
                height: 8,
                p: 0,
                border: 0,
                borderRadius: 4,
                cursor: "pointer",
                bgcolor: n === i ? "text.primary" : "divider",
                transition: "width 200ms, background-color 200ms",
              }}
            />
          ))}
        </Stack>
      </Stack>
    </Box>
  );
}
