// A live game against the coach. After each of your moves he rates it, stops
// the game if it was costly, and otherwise says a word and replies.
import { Chess } from "chess.js";
import { useAtom, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo } from "react";
import { DEFAULT_ENGINE } from "@/constants";
import { useChessActions } from "@/hooks/useChessActions";
import { useEngine } from "@/hooks/useEngine";
import { uciMoveParams } from "@/lib/chess";
import { hintAnswer, hintIdea } from "@/lib/coachHints";
import { aboutMyMove, aboutYourMove } from "@/lib/coachVoice";
import { closingAdvice, noteMove } from "@/lib/coachSummary";
import { getGameId, saveLiveMistakes } from "@/lib/coachHistory";
import { isEngineSupported } from "@/lib/engine/shared";
import { sleep } from "@/lib/helpers";
import { stopWarning } from "@/lib/playCoach";
import { Color, EngineName, MoveClassification } from "@/types/enums";
import { createCoachEyes } from "./coachEyes";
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

  // Your mistakes are ready in Practice once the game is over.
  const mistakes = (match?.over && match.mistakes) || undefined;
  const gameId = useMemo(() => getGameId(game), [game]);
  useEffect(() => {
    if (!mistakes?.length || !match) return;
    saveLiveMistakes({
      id: gameId,
      student: match.you,
      errors: mistakes,
      pgn: game.pgn(),
    });
  }, [gameId, mistakes]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (talk?: CoachTalk) =>
    update((m) => ({
      over: true,
      talk: { ...(talk ?? m.talk), note: closingAdvice(game, m.you, m) },
    }));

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

      update((m) => noteMove(m, game, verdict.move));

      const explained: CoachTalk = {
        ...aboutYourMove(game, verdict.move),
        icon: verdict.classification,
      };
      const warning = stopWarning(verdict.move);
      if (!warning) {
        update({ talk: explained });
        return true;
      }
      const { fenBefore } = verdict.move;
      update((m) => ({
        stop: { fen, fenBefore, explained },
        talk:
          // A second slip in the same spot: explain it in full.
          m.stop?.fenBefore === fenBefore
            ? {
                ...explained,
                mood: "worried",
                meme: undefined,
                threat: warning.threat,
              }
            : { mood: "worried", ...warning },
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
          return finish({
            mood: "happy",
            text: game.isCheckmate()
              ? "Checkmate! Good game."
              : "It's a draw. Good game!",
          });
        }
        const slipped =
          verdict.classification === MoveClassification.Blunder ||
          verdict.classification === MoveClassification.Mistake;
        const note = aboutMyMove(game, slipped);
        if (note)
          update((m) =>
            m.talk.tookBack || m.talk.hint ? {} : { talk: { ...m.talk, note } }
          );
        return;
      }

      // Your move was just played, or he opens the game.
      if (moves > 0 && !playedOn && !(await rateYourMove())) return;
      if (game.isGameOver()) return finish();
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
        text:
          you === Color.White
            ? "You have White, so you go first. Good luck!"
            : "You have Black, so I'll go first. Good luck!",
      },
    });
  };

  const playOn = () =>
    update((m) =>
      m.stop
        ? { stop: { ...m.stop, answer: "play on" }, talk: m.stop.explained }
        : {}
    );

  // An idea first, then the piece, then the move.
  const hint = match?.talk.hint?.fen === fen ? match.talk.hint : undefined;
  const askHint = async () => {
    if (hint) {
      const next = { ...hint, step: hint.step === 1 ? 2 : 3 } as const;
      return update((m) => ({
        talk: { ...m.talk, hint: next, note: hintAnswer(next) },
      }));
    }
    const best = (await eyes?.look(fen))?.position.lines[0];
    const idea = best && hintIdea(game, best);
    if (idea)
      update({
        talk: {
          mood: "thinking",
          text: idea,
          hint: { fen, uci: best.pv[0], step: 1 },
        },
      });
  };

  // Back to your previous turn: only your move if he hasn't replied yet.
  const takeBack = () => {
    update((m) => ({
      tookBack: (m.tookBack ?? 0) + 1,
      stop: m.stop && { ...m.stop, answer: "take back" },
      talk: {
        mood: "thinking",
        tookBack: true,
        text: "Sure, take another look. What could I do after each move you're thinking of?",
      },
    }));
    goToMove(moves - (yourTurn ? 2 : 1), game);
  };

  const resign = () =>
    finish({ mood: "neutral", text: "Good game! Thanks for playing." });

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
    hint,
    canHint: yourTurn && !!eyes && hint?.step !== 3 && !game.isGameOver(),
    askHint,
    canTakeBack: yourTurn && moves >= 2,
    start,
    playOn,
    takeBack,
    resign,
    leave,
    gameId,
    toPractice: mistakes?.length ?? 0,
  };
};
