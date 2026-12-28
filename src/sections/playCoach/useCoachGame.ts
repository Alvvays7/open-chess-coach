// A live game against the coach. After each of your moves he rates it, stops
// the game if it was costly, and otherwise says a word and replies.
import { Chess } from "chess.js";
import { useAtom, useSetAtom, useStore } from "jotai";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_ENGINE } from "@/constants";
import { useChessActions } from "@/hooks/useChessActions";
import { useEngine } from "@/hooks/useEngine";
import { uciMoveParams } from "@/lib/chess";
import { hintAnswer, hintIdea } from "@/lib/coachHints";
import { aboutMyMove, aboutYourMove } from "@/lib/coachVoice";
import { closingAdvice, noteMove, summarize } from "@/lib/coachSummary";
import { getGameId, saveLiveMistakes } from "@/lib/coachHistory";
import { isEngineSupported } from "@/lib/engine/shared";
import { sleep } from "@/lib/helpers";
import {
  habitsIn,
  notePlayed,
  PlayedGame,
  recallAtEnd,
  recallAtMistake,
  recallAtStart,
} from "@/lib/memory";
import { stopWarning } from "@/lib/playCoach";
import { loadPuzzles } from "@/lib/practice";
import { Color, EngineName, MoveClassification } from "@/types/enums";
import { createCoachEyes } from "./coachEyes";
import {
  changedElsewhere,
  coachBoardAtom,
  coachGameAtom,
  CoachTalk,
  elsewhereAtom,
  forgetMatch,
  loadMatch,
  Match,
  matchAtom,
  newCoachGame,
  SAVED_KEY,
  saveMatch,
  startFromAtom,
} from "./states";

// Long enough to see his reaction before he moves.
const REPLY_PAUSE_MS = 900;
const A_FEW_MOVES = 10; // resigning before this isn't really losing

export const useCoachGame = () => {
  const [game, setGame] = useAtom(coachGameAtom);
  const [match, setMatch] = useAtom(matchAtom);
  const setBoard = useSetAtom(coachBoardAtom);
  const { playMove, goToMove } = useChessActions(coachGameAtom);

  const startFrom = useSetAtom(startFromAtom);
  const store = useStore();
  const [following, setFollowing] = useAtom(elsewhereAtom);

  const { engine, failed, retry } = useEngine(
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
  const elsewhere = following && playing;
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

  // Two tabs with the game open: the one that moved last has it, and the
  // other one shows what happens there.
  const follow = useCallback(() => {
    const saved = loadMatch();
    setFollowing(!!saved);
    setGame(saved?.game ?? new Chess());
    setMatch(saved?.match ?? null);
  }, [setFollowing, setGame, setMatch]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if ((e.key === SAVED_KEY || e.key === null) && changedElsewhere())
        follow();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [follow]);

  useEffect(() => {
    if (!match) return;
    if (changedElsewhere()) follow();
    else if (!following) saveMatch(game, match);
  }, [game, match, following, follow]);

  // Your mistakes are ready in Practice once the game is over.
  const mistakes = (match?.over && match.mistakes) || undefined;
  const gameId = useMemo(() => getGameId(game), [game]);
  const [inPractice, setInPractice] = useState(0);
  useEffect(() => {
    if (!mistakes?.length || !match) return;
    try {
      // Playing on from a review can lead to the same mistake again: Practice
      // needs each position once.
      const known = match.from
        ? loadPuzzles().filter((p) => p.recordId !== gameId)
        : [];
      const fresh = mistakes.filter(
        (e) => !known.some((p) => p.error.fenBefore === e.fenBefore)
      );
      setInPractice(0);
      if (!fresh.length) return;
      saveLiveMistakes({
        id: gameId,
        student: match.you,
        errors: fresh,
        pgn: game.pgn(),
      });
      setInPractice(fresh.length);
    } catch (e) {
      console.error("Could not save the mistakes", e); // storage is full
      setInPractice(0);
    }
  }, [gameId, mistakes]); // eslint-disable-line react-hooks/exhaustive-deps

  // The game is over: what to take away from it, and what he'll remember.
  const finish = (talk?: CoachTalk, resigned = false) => {
    const m = store.get(matchAtom);
    if (!m || m.over) return;
    const slips = m.mistakes ?? [];
    const plies = game.history().length;
    const played: Omit<PlayedGame, "at" | "said"> = {
      result: resigned
        ? plies < A_FEW_MOVES
          ? "left"
          : "loss"
        : !game.isCheckmate()
          ? "draw"
          : game.turn() === m.you
            ? "loss"
            : "win",
      plies,
      mistakes: summarize(game, m).mistakes,
      habits: [...new Set(slips.flatMap(habitsIn))],
    };
    const said = m.said ?? [];
    // A game from a review is only for trying things: he doesn't count it.
    const counts = !m.from;
    const memory =
      counts && said.length < 2 ? recallAtEnd(played, slips) : undefined;
    const advice = closingAdvice(game, m.you, m);
    update({
      over: true,
      talk: {
        ...(talk ?? m.talk),
        note: memory?.instead
          ? memory.text
          : [memory?.text, advice].filter(Boolean).join(" ") || undefined,
      },
    });
    if (counts)
      notePlayed({
        ...played,
        at: Date.now(),
        said: memory ? [...said, memory.said] : said,
      });
  };

  // The board shows the last move, plus its badge once it's been rated.
  useEffect(() => {
    setBoard({ lastMove: game.history({ verbose: true }).at(-1) });
  }, [game, setBoard]);

  useEffect(() => {
    if (!eyes || !playing || stopped || elsewhere) return;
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
      update((m) => {
        // A second slip in the same spot: explain it in full.
        const again = m.stop?.fenBefore === fenBefore;
        // A slip you know from earlier games: he may say so, once a game.
        const slip = m.mistakes?.at(-1)?.ply === moves;
        const quiet =
          again || !!m.from || m.said?.some((k) => !k.startsWith("start"));
        const memory =
          slip && !quiet
            ? recallAtMistake(m.mistakes ?? [], warning.text)
            : undefined;
        return {
          stop: { fen, fenBefore, explained },
          talk: again
            ? {
                ...explained,
                mood: "worried",
                meme: undefined,
                threat: warning.threat,
              }
            : { mood: "worried", ...warning, note: memory?.text },
          said: memory ? [...(m.said ?? []), memory.said] : m.said,
        };
      });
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
  }, [eyes, fen, playing, stopped, elsewhere]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (you: Color, level: number) => {
    const memory = recallAtStart();
    const first =
      you === Color.White
        ? "You have White, so you go first."
        : "You have Black, so I'll go first.";
    setGame(newCoachGame(you, level));
    setMatch({
      you,
      elo: level,
      talk: { mood: "happy", text: `${first} ${memory?.text ?? "Good luck!"}` },
      said: memory && [memory.said],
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
    // Too late: you moved, or the game ended, while he was looking.
    const now = store.get(matchAtom);
    if (
      store.get(coachGameAtom).fen() !== fen ||
      !now ||
      now.over ||
      store.get(elsewhereAtom)
    )
      return;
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
    finish({ mood: "neutral", text: "Good game! Thanks for playing." }, true);

  // Back to the start screen, or to the position you came with.
  const playAgain = () => {
    if (!match?.from || changedElsewhere()) return leave();
    startFrom(match.you, match.elo, match.from);
  };

  const leave = () => {
    if (changedElsewhere()) return follow(); // a new game in another tab
    forgetMatch();
    setFollowing(false);
    setGame(new Chess());
    setMatch(null);
  };

  return {
    game,
    match,
    ready: !!engine,
    failed,
    retry,
    elsewhere,
    playHere: () => setFollowing(false),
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
    playAgain,
    leave,
    gameId,
    toPractice: mistakes?.length ? inPractice : 0,
  };
};
