import ChatBox from "@/components/chatBox";
import { buildCoachProfile, chatSystem, SUGGESTIONS } from "@/lib/coachChat";
import { CoachGameRecord, CoachStats } from "@/lib/coachHistory";
import { Paper } from "@mui/material";
import { useMemo } from "react";

// The Coach page's chat: questions about all your reviewed games.
export default function CoachChat({
  records,
  stats,
  rating,
  goal,
  ratingSite,
}: {
  records: CoachGameRecord[];
  stats: CoachStats;
  rating?: number;
  goal?: number;
  ratingSite?: string;
}) {
  const profile = useMemo(
    () => buildCoachProfile({ records, stats, rating, goal, ratingSite }),
    [records, stats, rating, goal, ratingSite]
  );
  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, borderRadius: "14px" }}
      component="section"
      aria-labelledby="chat-title"
    >
      <ChatBox
        title="Ask your coach"
        titleId="chat-title"
        system={() => chatSystem(profile)}
        moves={profile.moves}
        suggestions={SUGGESTIONS}
        noKeyText="Ask things like “What am I doing wrong?” and get answers from your own games, with the moves to look at."
        sentWhat="Your stats and mistakes"
      />
    </Paper>
  );
}
