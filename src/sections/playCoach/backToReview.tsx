// The way back to the review a game started from, at the same move.
import { useChessActions } from "@/hooks/useChessActions";
import { getGameFromPgn } from "@/lib/chess";
import { getGameId } from "@/lib/coachHistory";
import { useLoadPgn } from "@/sections/analysis/hooks/useLoadPgn";
import { boardAtom, gameAtom } from "@/sections/analysis/states";
import { Icon } from "@iconify/react";
import { Button } from "@mui/material";
import { useAtomValue } from "jotai";
import { useRouter } from "next/router";
import { useCoachGame } from "./useCoachGame";

export default function BackToReview({
  coach,
}: {
  coach: ReturnType<typeof useCoachGame>;
}) {
  const router = useRouter();
  const open = useAtomValue(gameAtom);
  const loadPgn = useLoadPgn();
  const { setPgn, resetToStartingPosition } = useChessActions(boardAtom);
  const from = coach.match?.from;
  if (!from) return null;

  const back = () => {
    const game = getGameFromPgn(from.pgn);
    const id = getGameId(game);
    // After a reload, or another review since, it has to be opened again.
    if (!open.history().length || getGameId(open) !== id)
      loadPgn(game, from.whiteAtBottom);
    if (from.board) setPgn(from.board);
    else resetToStartingPosition(from.pgn);
    if (!coach.playing) coach.leave();
    void router.push({ pathname: "/", query: { game: id } });
  };

  return (
    <Button
      color="inherit"
      size="small"
      onClick={back}
      startIcon={<Icon icon="mdi:arrow-left" />}
      sx={{ alignSelf: "center", minHeight: 40, color: "text.secondary" }}
    >
      Back to Game Review
    </Button>
  );
}
