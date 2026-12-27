// The Roadmap: your stage and its next goal first, the other stages folded.
import { APP_NAME } from "@/branding";
import FoldRow from "@/components/foldRow";
import { PageTitle } from "@/components/pageTitle";
import { ROADMAP } from "@/data/roadmap";
import Hero from "@/sections/roadmap/hero";
import RatingBar from "@/sections/roadmap/ratingBar";
import StageDetails from "@/sections/roadmap/stageDetails";
import { useRoadmap } from "@/sections/roadmap/useRoadmap";
import { Paper, Stack, Typography } from "@mui/material";

const TOP = ROADMAP[ROADMAP.length - 1].to;

export default function RoadmapPage() {
  const roadmap = useRoadmap();
  const { current, passed, goal, done } = roadmap;

  return (
    <Stack spacing={3} sx={{ maxWidth: 760, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle
        title={`${APP_NAME} · Roadmap 500 to ${TOP}`}
        heading={`Roadmap: 500 to ${TOP}`}
      />
      {/* Hidden, not missing, until your saved data is read: no wrong stage
          flashes by and nothing jumps. */}
      <Stack
        spacing={3}
        sx={{ visibility: roadmap.ready ? undefined : "hidden" }}
      >
        <Hero roadmap={roadmap} />
        <RatingBar roadmap={roadmap} />
      </Stack>

      {current && (
        <Paper
          variant="outlined"
          component="section"
          aria-labelledby="your-stage"
          sx={{ p: 2, borderRadius: "14px", borderColor: "text.primary" }}
        >
          <Typography fontSize="0.8rem" color="text.secondary">
            You are here · {current.from}–{current.to}
            {goal?.stage === current && " · Your goal"}
          </Typography>
          <Typography variant="subtitle1" component="h2" id="your-stage" mb={1}>
            {passed + 1}. {current.title}
          </Typography>
          <StageDetails stage={current} roadmap={roadmap} />
        </Paper>
      )}

      <Paper variant="outlined" sx={{ px: 2, borderRadius: "14px" }}>
        {ROADMAP.map((stage, i) => {
          if (stage === current) return null;
          const ticked = stage.skills.filter((s) => done.includes(s.id)).length;
          return (
            <FoldRow
              key={stage.id}
              heading="h2"
              title={`${i + 1}. ${stage.title}`}
              aside={[
                `${stage.from}–${stage.to}`,
                i < passed && "Passed",
                goal?.stage === stage && "Your goal",
                ticked > 0 && `${ticked} of ${stage.skills.length} ticked`,
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <Typography fontSize="0.95rem" fontWeight={600} mb={1}>
                {stage.focus}
              </Typography>
              <StageDetails stage={stage} roadmap={roadmap} />
            </FoldRow>
          );
        })}
      </Paper>

      <Typography fontSize="0.8rem" color="text.secondary">
        Ratings are Chess.com rapid ratings (Lichess ratings run higher). Each
        stage&apos;s goals are how real players rated at the top of that stage
        play on average, measured on 601 rated rapid games with the same rules
        as your reviews. Your numbers come from your own reviewed games.
      </Typography>
    </Stack>
  );
}
