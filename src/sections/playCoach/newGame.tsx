// The start screen: how strong the coach plays, and your side.
import {
  Button,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { ReactNode, useState } from "react";
import CoachAvatar from "@/components/coachAvatar";
import SpeechBubble from "@/components/speechBubble";
import { knownRating } from "@/lib/coachLevel";
import { coachLevels, LevelName, suggestedLevel } from "@/lib/playCoach";
import { Color } from "@/types/enums";

export type Side = Color | "random";

interface Props {
  side: Side;
  setSide: (side: Side) => void;
  onStart: (you: Color, elo: number) => void;
}

export default function NewGame({ side, setSide, onStart }: Props) {
  const [rating] = useState(knownRating);
  const [level, setLevel] = useState<LevelName>(() => suggestedLevel(rating));
  const levels = coachLevels(rating);

  const start = () => {
    const you =
      side !== "random"
        ? side
        : Math.random() < 0.5
          ? Color.White
          : Color.Black;
    onStart(you, levels[level]);
  };

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={1.25} alignItems="flex-start">
        <CoachAvatar mood="happy" size={72} />
        <SpeechBubble>
          <Typography fontWeight={600} fontSize="0.93rem" mb={0.4}>
            Let&apos;s play a game
          </Typography>
          <Typography fontSize="0.9rem" color="text.secondary">
            I&apos;ll talk you through your moves and stop you before a costly
            mistake counts. You can always take a move back.
          </Typography>
        </SpeechBubble>
      </Stack>

      <Choice
        label="How strong should I play?"
        value={level}
        onChange={setLevel}
        options={Object.entries(levels).map(([name, elo]) => ({
          value: name as LevelName,
          label: name,
          detail: String(elo),
        }))}
        hint={
          (rating ?? 0) < levels.Easy
            ? `Even on Easy I play at about ${levels.Easy}, which is tough if you're new. Take back as many moves as you like.`
            : undefined
        }
      />

      <Choice
        label="Your side"
        value={side}
        onChange={setSide}
        options={[
          { value: Color.White, label: "White" },
          { value: "random", label: "Random" },
          { value: Color.Black, label: "Black" },
        ]}
      />

      <Button variant="contained" size="large" fullWidth onClick={start}>
        Start game
      </Button>
    </Stack>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; detail?: string }[];
  hint?: ReactNode;
}

function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
  hint,
}: ChoiceProps<T>) {
  return (
    <Stack spacing={0.75}>
      <Typography fontSize="0.85rem" color="text.secondary">
        {label}
      </Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={value}
        onChange={(_, v) => v && onChange(v)}
        aria-label={label}
        sx={{
          "& .MuiToggleButton-root": {
            textTransform: "none",
            flexDirection: "column",
            lineHeight: 1.35,
          },
        }}
      >
        {options.map((o) => (
          <ToggleButton key={o.value} value={o.value}>
            {o.label}
            {o.detail && (
              <Typography component="span" fontSize="0.75rem">
                {o.detail}
              </Typography>
            )}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {hint && (
        <Typography fontSize="0.8rem" color="text.secondary">
          {hint}
        </Typography>
      )}
    </Stack>
  );
}
