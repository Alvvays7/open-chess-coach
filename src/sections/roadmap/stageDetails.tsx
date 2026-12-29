// A stage opened up: why it matters, its goals with your numbers, and its
// skills to tick off.
import { ROADMAP, RoadmapStage } from "@/data/roadmap";
import { formatMetric, MIN_GAMES, targetMet } from "@/lib/roadmapVoice";
import { Icon } from "@iconify/react";
import { Box, Stack, Typography } from "@mui/material";
import Skill from "./skill";
import { Roadmap } from "./useRoadmap";

interface Props {
  stage: RoadmapStage;
  roadmap: Roadmap;
}

export default function StageDetails({ stage, roadmap }: Props) {
  const { goalStats, enoughGames, done } = roadmap;
  const i = ROADMAP.indexOf(stage);
  const isPast = i < roadmap.passed;
  const ticked = stage.skills.filter((s) => done.includes(s.id)).length;

  return (
    <Stack spacing={2}>
      <Typography fontSize="0.95rem">
        {stage.why}
        {isPast &&
          " Your rating is past this stage. Its skills are still here to review."}
      </Typography>

      <Box>
        <Typography variant="subtitle2" component="h3" gutterBottom>
          {isPast
            ? "This stage's goals"
            : i === ROADMAP.length - 1
              ? "Roadmap done when"
              : "Ready for the next stage when"}
        </Typography>
        {stage.targets.map((t) => {
          const met = enoughGames && targetMet(t, goalStats!);
          return (
            <Stack
              key={t.label}
              direction="row"
              alignItems="center"
              gap={1}
              mb={0.5}
            >
              <Box
                color={met ? "success.main" : "text.secondary"}
                display="flex"
              >
                <Icon icon={met ? "mdi:check-circle" : "mdi:circle-outline"} />
              </Box>
              <Typography fontSize="0.95rem" flex={1}>
                {t.label}
              </Typography>
              {goalStats && (
                <Typography
                  fontSize="0.875rem"
                  color="text.secondary"
                  whiteSpace="nowrap"
                >
                  you: {formatMetric(t, goalStats)}
                </Typography>
              )}
            </Stack>
          );
        })}
        {goalStats && (
          <Typography fontSize="0.8rem" color="text.secondary">
            {enoughGames
              ? `Checked on your last ${goalStats.games} games, by the date you played them.`
              : `Checked once you have ${MIN_GAMES} reviewed games (you have ${goalStats.games}).`}
          </Typography>
        )}
      </Box>

      <Box>
        <Typography variant="subtitle2" component="h3" gutterBottom>
          Skills{" "}
          <Typography
            component="span"
            fontSize="0.875rem"
            color="text.secondary"
          >
            {ticked} of {stage.skills.length} ticked
          </Typography>
        </Typography>
        {stage.skills.map((skill) => (
          <Skill key={skill.id} skill={skill} roadmap={roadmap} />
        ))}
      </Box>
    </Stack>
  );
}
