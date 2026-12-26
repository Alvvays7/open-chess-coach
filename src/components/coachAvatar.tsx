// The coach's face: a round portrait whose expression follows each move.
// All faces are loaded up front and cross-faded, so switching never flickers.
// Big moments use a meme face when its picture exists, else the normal face.
import { Box } from "@mui/material";
import { useState } from "react";
import { asset } from "@/lib/asset";
import { CoachMeme, CoachMood } from "@/lib/commentary";

const MOODS: CoachMood[] = [
  "excited",
  "happy",
  "neutral",
  "thinking",
  "worried",
  "shocked",
];
const MEMES: CoachMeme[] = ["mindblown", "cool", "facepalm", "headinhands"];

interface Props {
  mood?: CoachMood;
  meme?: CoachMeme;
  size?: number;
  bounceKey?: string; // change it to replay the little pop
}

export default function CoachAvatar({
  mood = "happy",
  meme,
  size = 72,
  bounceKey,
}: Props) {
  const [loadedMemes, setLoadedMemes] = useState<Set<CoachMeme>>(new Set());
  const shown = meme && loadedMemes.has(meme) ? `meme-${meme}` : mood;

  const faces = [
    ...MOODS.map((m) => ({ id: m as string, src: `coach/${m}.jpg` })),
    ...MEMES.map((m) => ({ id: `meme-${m}`, src: `coach/meme-${m}.jpg` })),
  ];

  return (
    <Box
      key={bounceKey}
      sx={{
        position: "relative",
        // On phones a big portrait would squeeze the bubble next to it.
        width: { xs: Math.min(size, 56), sm: size },
        height: { xs: Math.min(size, 56), sm: size },
        flexShrink: 0,
        borderRadius: "50%",
        overflow: "hidden",
        border: 2,
        borderColor: "background.paper",
        boxShadow: (t) => `0 0 0 1px ${t.palette.divider}`,
        bgcolor: "#F3F2EE",
        animation: "coachPop 360ms ease-out",
        "@keyframes coachPop": {
          "0%": { transform: "scale(1)" },
          "40%": { transform: "scale(1.06)" },
          "100%": { transform: "scale(1)" },
        },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      {faces.map((f) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={f.id}
          src={asset(f.src)}
          alt={f.id === shown ? "Your coach" : ""}
          aria-hidden={f.id !== shown}
          width={size}
          height={size}
          onLoad={
            f.id.startsWith("meme-")
              ? () =>
                  setLoadedMemes((s) =>
                    new Set(s).add(f.id.slice(5) as CoachMeme)
                  )
              : undefined
          }
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: f.id === shown ? 1 : 0,
            transition: "opacity 160ms ease-out",
          }}
        />
      ))}
    </Box>
  );
}
