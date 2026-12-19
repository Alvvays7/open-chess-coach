// The coach mascot: a small pawn with a face that reacts to each move.
// Drawn in SVG so it follows the light/dark theme. Swap for an illustration later.
import { Box, useTheme } from "@mui/material";
import { CoachMood } from "@/lib/commentary";

interface Props {
  mood?: CoachMood;
  size?: number;
  bounceKey?: string; // change it to replay the little bounce
}

export default function CoachMascot({
  mood = "happy",
  size = 64,
  bounceKey,
}: Props) {
  const theme = useTheme();
  const body = theme.palette.text.primary;
  const face = theme.palette.background.paper;
  const blush = "#F2A7A7";

  const eyes = (() => {
    switch (mood) {
      case "excited":
        return (
          <g stroke={face} strokeWidth={2.2} fill="none" strokeLinecap="round">
            <path d="M24.5 20 q2.5 -3.2 5 0" />
            <path d="M34.5 20 q2.5 -3.2 5 0" />
          </g>
        );
      case "shocked":
        return (
          <g fill={face}>
            <circle cx={27} cy={19} r={3.2} />
            <circle cx={37} cy={19} r={3.2} />
            <circle cx={27} cy={19} r={1.3} fill={body} />
            <circle cx={37} cy={19} r={1.3} fill={body} />
          </g>
        );
      case "worried":
        return (
          <g>
            <g stroke={face} strokeWidth={1.8} strokeLinecap="round">
              <path d="M24 15.5 l5 -1.6" />
              <path d="M40 15.5 l-5 -1.6" />
            </g>
            <circle cx={27} cy={19.5} r={2} fill={face} />
            <circle cx={37} cy={19.5} r={2} fill={face} />
          </g>
        );
      case "thinking":
        return (
          <g fill={face}>
            <circle cx={28} cy={18} r={2} />
            <circle cx={38} cy={18} r={2} />
          </g>
        );
      default:
        return (
          <g fill={face}>
            <circle cx={27} cy={19} r={2.1} />
            <circle cx={37} cy={19} r={2.1} />
          </g>
        );
    }
  })();

  const mouth = (() => {
    const stroke = {
      stroke: face,
      strokeWidth: 2,
      fill: "none",
      strokeLinecap: "round" as const,
    };
    switch (mood) {
      case "excited":
        return <path d="M26.5 24 q5.5 6.5 11 0 z" fill={face} />;
      case "happy":
        return <path d="M27.5 24.5 q4.5 4 9 0" {...stroke} />;
      case "neutral":
        return <path d="M28.5 25.5 h7" {...stroke} />;
      case "thinking":
        return <path d="M29 26 q3 -1.6 6 0.4" {...stroke} />;
      case "worried":
        return <path d="M27.5 27 q4.5 -3.5 9 0" {...stroke} />;
      case "shocked":
        return <ellipse cx={32} cy={26.5} rx={2.6} ry={3} fill={face} />;
    }
  })();

  return (
    <Box
      key={bounceKey}
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        animation: "coachBounce 420ms ease-out",
        "@keyframes coachBounce": {
          "0%": { transform: "translateY(0) scale(1)" },
          "35%": { transform: "translateY(-5px) scale(1.04)" },
          "100%": { transform: "translateY(0) scale(1)" },
        },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <circle cx={32} cy={20} r={13.5} fill={body} />
        <rect x={20} y={32} width={24} height={5} rx={2.5} fill={body} />
        <path d="M22.5 38 Q32 36 41.5 38 L46 52 H18 Z" fill={body} />
        <rect x={13} y={51} width={38} height={8} rx={4} fill={body} />
        {(mood === "happy" || mood === "excited") && (
          <g fill={blush} opacity={0.75}>
            <ellipse cx={23} cy={24.5} rx={2.2} ry={1.4} />
            <ellipse cx={41} cy={24.5} rx={2.2} ry={1.4} />
          </g>
        )}
        {eyes}
        {mouth}
        {mood === "excited" && (
          <g fill={theme.palette.warning.main}>
            <path d="M52 8 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" />
            <path d="M9 14 l.9 2.1 2.1 .9 -2.1 .9 -.9 2.1 -.9 -2.1 -2.1 -.9 2.1 -.9z" />
          </g>
        )}
        {mood === "thinking" && (
          <g fill={body} opacity={0.5}>
            <circle cx={49} cy={10} r={1.6} />
            <circle cx={54} cy={6} r={2.2} />
          </g>
        )}
      </svg>
    </Box>
  );
}
