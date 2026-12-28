// "Play from here": takes a position of the review to a game against the
// coach. The way back is on the Play page (playCoach/backToReview.tsx).
import { knownRating } from "@/lib/coachLevel";
import { coachLevels, yourLevel } from "@/lib/playCoach";
import { aboutPosition } from "@/lib/positionTalk";
import { opponentAtom } from "@/sections/play/states";
import {
  From,
  startFromAtom,
  unfinishedMatch,
} from "@/sections/playCoach/states";
import { Color } from "@/types/enums";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { useRouter } from "next/router";
import { useStudentInfo } from "./hooks/useStudentSide";
import {
  boardAtom,
  boardOrientationAtom,
  currentPositionAtom,
  gameAtom,
} from "./states";

// The start that waits for your answer, while another game isn't finished.
const waitingAtom = atom<{ you: Color; from: From } | null>(null);

const useBegin = () => {
  const router = useRouter();
  const startFrom = useSetAtom(startFromAtom);
  const setOpponent = useSetAtom(opponentAtom);

  return ({ you, from }: { you: Color; from: From }) => {
    const rating = knownRating();
    startFrom(you, coachLevels(rating)[yourLevel(rating)], from);
    setOpponent("coach");
    void router.push("/play");
  };
};

export const usePlayFromHere = () => {
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const position = useAtomValue(currentPositionAtom);
  const whiteAtBottom = useAtomValue(boardOrientationAtom);
  const { side } = useStudentInfo();
  const setWaiting = useSetAtom(waitingAtom);
  const begin = useBegin();

  const play = (fen: string, intro: string) => {
    const start = {
      you: side as Color,
      from: {
        fen,
        intro,
        pgn: game.pgn(),
        board: board.history().length ? board.pgn() : "",
        whiteAtBottom,
      },
    };
    if (unfinishedMatch()) setWaiting(start);
    else begin(start);
  };

  const { lastMove } = position;
  return {
    // From the position on the board, unless the game is over there.
    playFromHere:
      game.history().length > 0 &&
      !board.isGameOver() &&
      (() =>
        play(
          board.fen(),
          aboutPosition(board.fen(), side as Color, position.eval?.lines[0])
        )),
    // From just before the last move, to try something else.
    playInstead: () =>
      lastMove &&
      play(
        lastMove.before,
        aboutPosition(
          lastMove.before,
          side as Color,
          position.lastEval?.lines[0],
          lastMove.san
        )
      ),
  };
};

export function AskToReplace() {
  const [waiting, setWaiting] = useAtom(waitingAtom);
  const begin = useBegin();
  const close = () => setWaiting(null);

  return (
    <Dialog open={!!waiting} onClose={close}>
      <DialogTitle>Start a new game with the coach?</DialogTitle>
      <DialogContent>
        <Typography>
          You haven&apos;t finished your last one. Starting here replaces it.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Keep my game</Button>
        <Button
          variant="contained"
          onClick={() => {
            close();
            if (waiting) begin(waiting);
          }}
        >
          Start here
        </Button>
      </DialogActions>
    </Dialog>
  );
}
