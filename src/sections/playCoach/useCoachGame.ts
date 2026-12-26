// A live game against the coach. After each of your moves he rates it, stops
// the game if it was costly, and otherwise says a word and replies.
import { Chess } from "chess.js";
import { useAtom, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo } from "react";
import { DEFAULT_ENGINE, moveClassificationLabels } from "@/constants";
import { useChessActions } from "@/hooks/useChessActions";
import { useEngine } from "@/hooks/useEngine";
import { uciMoveParams } from "@/lib/chess";
import { isEngineSupported } from "@/lib/engine/shared";
import { sleep } from "@/lib/helpers";
import { stopQuestion } from "@/lib/playCoach";
import { Color, EngineName, MoveClassification } from "@/types/enums";
import { createCoachEyes, Verdict } from "./coachEyes";
import {
  coachBoardAtom,
  coachGameAtom,
  CoachTalk,
  forgetMatch,
  loadMatch,
  Match,
  matchAtom,
  newCoachGame,
  saveMatch,
} from "./states";

// Long enough to see his reaction before he moves.
const REPLY_PAUSE_MS = 900;

const talkAbout = ({ san, classification, comment }: Verdict): CoachTalk => ({
  mood: comment?.mood ?? "neutral",
  meme: comment?.meme,
  title: classification
    ? `${san} is ${moveClassificationLabels[classification]}`
    : san,
  icon: classification,
  text: comment?.text,
});

export const useCoachGame = () => {
  const [game, setGame] = useAtom(coachGameAtom);
  const [match, setMatch] = useAtom(matchAtom);
  const setBoard = useSetAtom(coachBoardAtom);
  const { playMove, goToMove } = useChessActions(coachGameAtom);

  const engine = useEngine(
    isEngineSupported(DEFAULT_ENGINE) ? DEFAULT_ENGINE : EngineName.Stockfish11
  );
  const elo = match?.elo;
  const eyes = useMemo(
    () => (engine && elo ? createCoachEyes(engine, elo) : null),
    [engine, elo]
  );

  const fen = game.fen();
  const moves = game.history().length;
  const playing = !!match && !match.over;
  const yourTurn = playing && game.turn() === match.you;
  const stop = match?.stop?.fen === fen ? match.stop : undefined;
  const stopped = !!stop && !stop.answer;
  const playedOn = stop?.answer === "play on";

  const update = useCallback(
    (change: Partial<Match> | ((m: Match) => Partial<Match>)) =>
      setMatch(
        (m) =>
          m && { ...m, ...(typeof change === "function" ? change(m) : change) }
      ),
    [setMatch]
  );

  // Pick up where you left off.
  useEffect(() => {
    if (match) return;
    const saved = loadMatch();
    if (!saved) return;
    setGame(saved.game);
    setMatch(saved.match);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (match) saveMatch(game, match);
  }, [game, match]);

  // The board shows the last move, plus its badge once it's been rated.
  useEffect(() => {
    setBoard({ lastMove: game.history({ verbose: true }).at(-1) });
  }, [game, setBoard]);

  useEffect(() => {
    if (!eyes || !playing || stopped) return;
    let left = false; // the position changed, or you left the page

    const rateYourMove = async () => {
      const verdict = await eyes.judgeLastMove(game, true);
      if (left) return false;
      setBoard((b) => ({
        ...b,
        eval: { lines: [], moveClassification: verdict.classification },
      }));

      const explained = talkAbout(verdict);
      const question = stopQuestion(verdict.move);
      if (!question) {
        update({ talk: explained });
        return true;
      }
      const { fenBefore } = verdict.move;
      update((m) => ({
        stop: { fen, fenBefore, explained },
        talk:
          // A second slip in the same spot: explain it instead of asking.
          m.stop?.fenBefore === fenBefore
            ? { mood: "worried", title: "Not yet", text: explained.text }
            : { mood: "worried", title: "Wait a second", text: question },
      }));
      return false;
    };

    const run = async () => {
      if (yourTurn && moves === 0) {
        eyes.look(fen);
        return;
      }

      if (yourTurn) {
        const verdict = await eyes.judgeLastMove(game, false);
        if (left) return;
        if (game.isGameOver()) {
          const { mood, text } = talkAbout(verdict);
          return update({
            over: true,
            talk: { mood, title: "Good game", text },
          });
        }
        const slipped =
          verdict.classification === MoveClassification.Blunder ||
          verdict.classification === MoveClassification.Mistake;
        if (slipped) {
          const rival = match.you === Color.White ? "Black" : "White";
          update((m) => ({
            talk: {
              ...m.talk,
              note: `${rival} just slipped with ${verdict.san}. Can you use it?`,
            },
          }));
        }
        return;
      }

      // Your move was just played, or he opens the game.
      if (moves > 0 && !playedOn && !(await rateYourMove())) return;
      if (game.isGameOver()) return update({ over: true });
      const [reply] = await Promise.all([
        eyes.pickMove(game),
        sleep(REPLY_PAUSE_MS),
      ]);
      if (!left && reply) playMove(uciMoveParams(reply));
    };
    run();

    return () => {
      left = true;
    };
  }, [eyes, fen, playing, stopped]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (you: Color, level: number) => {
    setGame(newCoachGame(you, level));
    setMatch({
      you,
      elo: level,
      talk: {
        mood: "happy",
        title: "Good luck!",
        text:
          you === Color.White
            ? "You have White, so you start."
            : "You have Black, so I start.",
      },
    });
  };

  const playOn = () =>
    update((m) =>
      m.stop
        ? { stop: { ...m.stop, answer: "play on" }, talk: m.stop.explained }
        : {}
    );

  // Back to your previous turn: only your move if he hasn't replied yet.
  const takeBack = () => {
    update((m) => ({
      stop: m.stop && { ...m.stop, answer: "take back" },
      talk: {
        mood: "thinking",
        title: "Your move again",
        text: "Take your time. What changes after each move you're thinking of?",
      },
    }));
    goToMove(moves - (yourTurn ? 2 : 1), game);
  };

  const resign = () =>
    update({
      over: true,
      talk: {
        mood: "neutral",
        title: "Good game",
        text: "Let's look at where it turned.",
      },
    });

  // Back to the start screen.
  const leave = () => {
    forgetMatch();
    setGame(new Chess());
    setMatch(null);
  };

  return {
    game,
    match,
    ready: !!engine,
    playing,
    yourTurn,
    stopped,
    canTakeBack: yourTurn && moves >= 2,
    start,
    playOn,
    takeBack,
    resign,
    leave,
  };
};
