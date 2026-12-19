// The coach's face: a round portrait whose expression follows each move.
// All faces are loaded up front and cross-faded, so switching never flickers.
import { Box } from "@mui/material";
import { asset } from "@/lib/asset";
import { CoachMood } from "@/lib/commentary";

const MOODS: CoachMood[] = [
  "excited",
  "happy",
  "neutral",
  "thinking",
  "worried",
  "shocked",
];

interface Props {
  mood?: CoachMood;
  size?: number;
  bounceKey?: string; // change it to replay the little pop
}

export default function CoachAvatar({
  mood = "happy",
  size = 72,
  bounceKey,
}: Props) {
  return (
    <Box
      key={bounceKey}
      sx={{
        position: "relative",
        width: size,
        height: size,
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
      {MOODS.map((m) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={m}
          src={asset(`coach/${m}.jpg`)}
          alt={m === mood ? "Your coach" : ""}
          aria-hidden={m !== mood}
          width={size}
          height={size}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: m === mood ? 1 : 0,
            transition: "opacity 160ms ease-out",
          }}
        />
      ))}
    </Box>
  );
}
