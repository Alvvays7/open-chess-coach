// The talking coach: a mascot and a speech bubble that comments on every move,
// with Retry, Best move, Show why (the line played out on the board, plus the
// AI's words when one is set up) and a walk through the key moments.
import { asset } from "@/lib/asset";
import CoachAvatar from "@/components/coachAvatar";
import CoachText from "@/components/coachText";
import { useChessActions } from "@/hooks/useChessActions";
import {
  CoachMeme,
  CoachMood,
  ERROR_CLASSES,
  getCommentary,
} from "@/lib/commentary";
import { isDrawByRuleAt, uciMoveParams } from "@/lib/chess";
import { moveClassificationLabels } from "@/constants";
import { buildGameStory, buildWatchedStory } from "@/lib/gameStory";
import { MoveClassification } from "@/types/enums";
import { playSoundFromMove } from "@/lib/sounds";
import { Chess, Move } from "chess.js";
import { Icon } from "@iconify/react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Link,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import Image from "next/image";
import NextLink from "next/link";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useAtomLocalStorage } from "@/hooks/useAtomLocalStorage";
import { closeDeepTip, DEEP_DEPTH, deepTipClosed } from "@/lib/coachLevel";
import {
  boardAtom,
  coachArrowsAtom,
  currentPositionAtom,
  engineDepthAtom,
  engineNameAtom,
  evaluationProgressAtom,
  gameAtom,
  gameEvalAtom,
  showBestMoveArrowAtom,
} from "../../states";
import { useMoveExplanation } from "./explainMove";
import { useStudentInfo } from "../../hooks/useStudentSide";
import { useCoachLevel } from "../../hooks/useCoachLevel";
import { buildLine, describeMove, summarizeLine } from "./coachLine";
import {
  coachModeAtom,
  toUci,
  useLinePlayer,
  useRetryJudge,
} from "./coachModes";

const KEY_CLASSES = [
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];

export default function CoachBubble() {
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const [gameEval, setGameEvalAtom] = useAtom(gameEvalAtom);
  // The review was made with other engine settings than the ones set now:
  // moves you try are then judged differently from the game's own moves.
  const engineName = useAtomValue(engineNameAtom);
  const [engineDepth, setEngineDepth] = useAtomLocalStorage(
    "engine-depth-v2",
    engineDepthAtom
  );
  const reviewSettings = gameEval?.settings;
  const outdated =
    !!reviewSettings &&
    (reviewSettings.engine !== engineName ||
      reviewSettings.depth !== engineDepth);
  const position = useAtomValue(currentPositionAtom);
  const progress = useAtomValue(evaluationProgressAtom);
  const setShowArrow = useSetAtom(showBestMoveArrowAtom);
  const setCoachArrows = useSetAtom(coachArrowsAtom);
  const [mode, setMode] = useAtom(coachModeAtom);
  const { goToMove } = useChessActions(boardAtom);
  const setBoard = useSetAtom(boardAtom);
  const ai = useMoveExplanation();
  const isPhone = useMediaQuery(useTheme().breakpoints.down("sm"));

  const { side: student, watching } = useStudentInfo();
  const level = useCoachLevel();
  // A strong player gets one suggestion to review deeper.
  const [deepTipOff, setDeepTipOff] = useState(deepTipClosed);
  const gameMoves = useMemo(() => game.history({ verbose: true }), [game]);
  const boardMoves = board.history({ verbose: true });
  const idx = position.currentMoveIdx; // undefined when off the game's moves

  // The student's key moments: brilliant moves and big errors.
  const keyMoments = useMemo(() => {
    if (!gameEval) return [];
    return gameMoves
      .map((m, i) => ({ m, ply: i + 1 }))
      .filter(
        ({ m, ply }) =>
          m.color === student &&
          KEY_CLASSES.includes(
            gameEval.positions[ply]?.moveClassification as MoveClassification
          )
      )
      .map(({ ply }) => ply);
  }, [gameEval, gameMoves, student]);

  const exitMode = () => {
    setMode({ kind: "normal" });
    setShowArrow(true);
    setCoachArrows([]);
  };

  // A new game resets the coach.
  useEffect(() => {
    setMode({ kind: "normal" });
    setShowArrow(true);
    setCoachArrows([]);
  }, [game, setMode, setShowArrow, setCoachArrows]);

  const { lineMoves, line, goStep, startLine } = useLinePlayer({
    mode,
    setMode,
    game,
    gameMoves,
    board,
    setBoard,
    student,
    setShowArrow,
    setCoachArrows,
    exitMode,
  });
  useRetryJudge({
    mode,
    setMode,
    game,
    board,
    boardMoves,
    gameEval,
    position,
    goToMove,
    setShowArrow,
    exitMode,
  });

  // ---- what the coach says ----------------------------------------------------
  const lastMove = position.lastMove;
  const cls = position.eval?.moveClassification;
  const isError = !!cls && ERROR_CLASSES.includes(cls);
  const bestUci = position.lastEval?.bestMove;
  const nextKey = keyMoments.find((p) => p > (idx ?? boardMoves.length));

  // The coach's summary of the whole game, shown at the start.
  const story = useMemo(() => {
    if (!gameEval || gameEval.positions.length !== gameMoves.length + 1)
      return undefined;
    try {
      return watching
        ? buildWatchedStory(game, gameEval)
        : buildGameStory(game, gameEval, student);
    } catch {
      return undefined;
    }
  }, [game, gameEval, gameMoves.length, student, watching]);

  // The game's last move ended it in a draw by repetition or the 50-move rule.
  const drawRule = useMemo(() => {
    if (!gameMoves.length || idx !== gameMoves.length) return undefined;
    const fens = [gameMoves[0].before, ...gameMoves.map((m) => m.after)];
    const rule = isDrawByRuleAt(fens, fens.length - 1);
    return rule === "repetition" || rule === "fifty" ? rule : undefined;
  }, [gameMoves, idx]);

  // The same player's previous move, if it was a big error: it may be what
  // made this position hard. Only on the game's own moves.
  const earlierError = useMemo(() => {
    if (idx === undefined || idx < 3 || !gameEval) return undefined;
    const ply = idx - 2;
    const c = gameEval.positions[ply]?.moveClassification;
    if (c !== MoveClassification.Mistake && c !== MoveClassification.Blunder)
      return undefined;
    const san = gameMoves[ply - 1]?.san;
    if (!san) return undefined;
    return `${Math.ceil(ply / 2)}${ply % 2 === 1 ? "." : "..."} ${san}`;
  }, [idx, gameEval, gameMoves]);

  const commentary = useMemo(() => {
    if (!lastMove || !position.lastEval || !position.eval) return undefined;
    return getCommentary({
      fenBefore: lastMove.before,
      uci: toUci(lastMove),
      classification: position.eval.moveClassification,
      linesBefore: position.lastEval.lines,
      lineAfter: position.eval.lines[0],
      opening: position.eval.opening,
      isStudent: lastMove.color === student,
      drawRule,
      level,
      earlierError,
    });
  }, [
    lastMove,
    position.lastEval,
    position.eval,
    student,
    drawRule,
    level,
    earlierError,
  ]);

  const goTo = (ply: number) => {
    exitMode();
    goToMove(ply, game);
  };

  const startRetry = () => {
    if (!lastMove || idx === undefined) return;
    setMode({
      kind: "retry",
      idx,
      fenBefore: lastMove.before,
      color: lastMove.color,
      tries: 0,
    });
    setShowArrow(false);
    goToMove(idx - 1, game);
  };

  // Punish it: the opponent just erred; find the best reply on the board.
  const startPunish = () => {
    if (!lastMove || idx === undefined) return;
    setMode({
      kind: "retry",
      idx: idx + 1,
      fenBefore: lastMove.after,
      color: student,
      tries: 0,
      punish: true,
    });
    setShowArrow(false);
  };

  // The best move at a game ply, played out on the board with what follows.
  // returnTo: where Back to game goes (default: the move at fromIdx).
  // While exploring: take back the last move, and play another in its place.
  const replaceLastMove = (uci?: string) => {
    const g = new Chess();
    g.loadPgn(board.pgn());
    const undone = g.undo();
    if (!undone) return;
    let sound: Move = undone;
    if (uci) {
      try {
        sound = g.move(uciMoveParams(uci));
      } catch {
        return;
      }
    }
    playSoundFromMove(sound);
    setBoard(g);
  };

  const showBest = (fromIdx: number, returnTo?: number) => {
    const best = gameEval?.positions[fromIdx - 1]?.lines[0];
    // The position before ply fromIdx. Past the game's last move (the best
    // reply to a final blunder), it's the position the game ended in.
    const before =
      gameMoves[fromIdx - 1]?.before ??
      (fromIdx - 1 === gameMoves.length ? gameMoves.at(-1)?.after : undefined);
    if (!best?.pv.length || !before) return;
    const first = buildLine(before, best.pv, 1)[0];
    if (!first) return;
    const yours = first.color === student;
    startLine({
      idx: fromIdx,
      startPly: fromIdx - 1,
      purpose: "best",
      moves: best.pv,
      lineEval: { cp: best.cp, mate: best.mate },
      title: yours
        ? `${first.san} was the best move.`
        : `${first.san} was ${first.color === "w" ? "White" : "Black"}'s best move.`,
      intro: "Watch the line the engine expected.",
      studentDefends: false,
      returnTo,
    });
  };

  // Retry a move from the game (also from inside a line).
  const retryFrom = (ply: number) => {
    const m = gameMoves[ply - 1];
    if (!m) return;
    setCoachArrows([]);
    setMode({
      kind: "retry",
      idx: ply,
      fenBefore: m.before,
      color: m.color,
      tries: 0,
    });
    setShowArrow(false);
    goToMove(ply - 1, game);
  };

  // Show why: what the engine sees after the move on the board, played out.
  const lineAfter = position.eval?.lines[0];
  const canShowWhy =
    idx !== undefined &&
    !!lastMove &&
    !!lineAfter?.pv.length &&
    !new Chess(lastMove.after).isGameOver();
  const showWhy = () => {
    if (!canShowWhy || !lastMove || !lineAfter || idx === undefined) return;
    const error = isError;
    const mine = lastMove.color === student;
    const label = cls ? moveClassificationLabels[cls] : "";
    if (ai.configured && ai.canExplain && ai.current?.status !== "done")
      ai.explain(commentary?.text);
    startLine({
      idx,
      startPly: idx,
      purpose: error ? "why" : "idea",
      moves: lineAfter.pv,
      lineEval: { cp: lineAfter.cp, mate: lineAfter.mate },
      title: error
        ? `Why ${lastMove.san} is ${label}`
        : `The idea behind ${lastMove.san}`,
      intro: error
        ? `${commentary?.text ?? ""} Watch what happens next.`.trim()
        : "Here's what the engine sees coming.",
      studentDefends: error && mine,
      erred: error && mine,
      aiKey: `${lastMove.before}|${lastMove.san}`,
    });
  };

  // ---- render -----------------------------------------------------------------
  let mood: CoachMood = "happy";
  let meme: CoachMeme | undefined;
  let title: ReactNode = null;
  let text: ReactNode = null;
  const actions: ReactNode[] = [];
  const btn = (
    label: string,
    onClick: () => void,
    icon?: string,
    primary = false
  ) => (
    <Button
      key={label}
      size="small"
      variant={primary ? "contained" : "outlined"}
      color={primary ? "primary" : "inherit"}
      startIcon={icon ? <Icon icon={icon} /> : undefined}
      onClick={onClick}
      sx={{ py: 0.4, px: 1.25, fontSize: "0.8rem", minWidth: 0 }}
    >
      {label}
    </Button>
  );

  if (!gameEval) {
    mood = progress > 0 ? "thinking" : "happy";
    text =
      progress > 0
        ? `I'm going through your game… ${Math.round(progress)}%`
        : "Hi! I'm your coach. Press Analyze and I'll go through this game with you, move by move.";
  } else if (mode.kind === "retry") {
    const who =
      mode.color === student ? "you" : mode.color === "w" ? "White" : "Black";
    const backTo = Math.min(
      mode.punish ? mode.idx - 1 : mode.idx,
      gameMoves.length
    );
    if (mode.result === "correct") {
      mood = "excited";
      title = mode.punish ? "You punished it!" : "Nice, you found it!";
      text = mode.bestSan
        ? `${mode.answerSan} ${mode.punish ? "punishes it" : "works"} just as well. The engine's first choice was ${mode.bestSan}.`
        : mode.punish
          ? `${mode.answerSan} makes the most of ${student === "w" ? "Black" : "White"}'s mistake.`
          : `${mode.answerSan} is a strong move here.`;
      actions.push(
        btn(
          "Continue",
          () => goTo(Math.min(mode.idx, gameMoves.length)),
          "mdi:arrow-right",
          true
        )
      );
    } else if (mode.result === "checking") {
      mood = "thinking";
      title = "Let me check that move…";
      text = "The engine didn't list it, so I'm working out how good it is.";
    } else if (mode.punish) {
      mood = mode.result === "wrong" ? "thinking" : "happy";
      title =
        mode.result === "wrong"
          ? "Not quite. Try again."
          : "Your turn: punish it";
      text = `${student === "w" ? "Black" : "White"} just slipped. Find the strongest reply for ${student === "w" ? "White" : "Black"} and play it on the board.`;
      actions.push(
        btn(
          "Show answer",
          () => showBest(mode.idx, backTo),
          "mdi:lightbulb-on-outline"
        )
      );
      actions.push(btn("Back to game", () => goTo(backTo), "mdi:undo"));
    } else {
      mood = mode.result === "wrong" ? "thinking" : "neutral";
      title = mode.result === "wrong" ? "Not quite. Try again." : "Your turn";
      text = `Find a better move for ${who}. Play it on the board.`;
      actions.push(
        btn("Show answer", () => showBest(mode.idx), "mdi:lightbulb-on-outline")
      );
      actions.push(btn("Back to game", () => goTo(mode.idx), "mdi:undo"));
    }
  } else if (mode.kind === "line" && line) {
    const back = () =>
      goTo(Math.min(mode.returnTo ?? mode.idx, gameMoves.length));
    if (line.exploring) {
      mood = "thinking";
      title = "You're exploring";
      text = commentary
        ? `${lastMove?.san}: ${commentary.text}`
        : "Play any moves you like. I'll follow along, and the engine lines below show the best moves.";
      actions.push(
        btn("Back to the line", () => goStep(line.step), "mdi:undo", true)
      );
      actions.push(btn("Back to game", back, "mdi:keyboard-return"));
    } else {
      const step = line.step;
      const startFen =
        mode.startPly === 0
          ? gameMoves[0]?.before
          : gameMoves[mode.startPly - 1]?.after;
      mood = line.atEnd && mode.erred ? "thinking" : "happy";
      title = mode.title;
      text =
        step === 0
          ? mode.intro
          : describeMove(lineMoves[step - 1], student, mode.studentDefends) +
            (line.atEnd && startFen
              ? " " +
                summarizeLine(
                  startFen,
                  lineMoves,
                  student,
                  mode.purpose,
                  mode.lineEval
                )
              : "");
      if (line.atEnd) {
        if (mode.erred) {
          actions.push(
            btn(
              "Try a better move",
              () => retryFrom(mode.idx),
              "mdi:refresh",
              true
            )
          );
          actions.push(
            btn(
              "Best move",
              () => showBest(mode.idx),
              "mdi:lightbulb-on-outline"
            )
          );
        }
        actions.push(
          btn("Back to game", back, "mdi:keyboard-return", !mode.erred)
        );
      } else {
        actions.push(btn("Back to game", back, "mdi:keyboard-return"));
      }
    }
  } else if (boardMoves.length === 0) {
    mood = story?.mood ?? "happy";
    title = story?.title ?? "Ready when you are!";
    text = story
      ? story.lines.join(" ")
      : "Step through the game with the arrow keys and I'll comment on every move.";
    actions.push(btn("Start review", () => goTo(1), "mdi:play", true));
    if (story?.turningPly)
      actions.push(
        btn("Turning point", () => goTo(story.turningPly!), "mdi:flag-outline")
      );
    if (keyMoments.length)
      actions.push(
        btn(
          `Key moments (${keyMoments.length})`,
          () => goTo(keyMoments[0]),
          "mdi:star-four-points-outline"
        )
      );
    // Sharing lives in the "Share this game" button below the scores.
  } else if (lastMove && !commentary) {
    mood = "thinking";
    text = "Let me look at this position…";
  } else if (lastMove && commentary) {
    mood = commentary.mood;
    meme = commentary.meme;
    title = cls ? (
      <>
        {lastMove.san} is {moveClassificationLabels[cls]}
      </>
    ) : (
      lastMove.san
    );
    text = commentary.text;
    if (idx === undefined) {
      // A mistake while exploring: show what was better, or take it back.
      const better =
        position.lastEval?.bestMove ?? position.lastEval?.lines[0]?.pv[0];
      if (isError && better && better !== toUci(lastMove)) {
        actions.push(
          btn(
            "Best move",
            () => replaceLastMove(better),
            "mdi:lightbulb-on-outline",
            true
          )
        );
        actions.push(btn("Take back", () => replaceLastMove(), "mdi:undo"));
      }
      actions.push(
        btn(
          "Back to game",
          () => {
            // Back to the move where the explored moves left the game.
            let ply = 0;
            while (
              ply < boardMoves.length &&
              ply < gameMoves.length &&
              boardMoves[ply].san === gameMoves[ply].san
            )
              ply++;
            goTo(ply);
          },
          "mdi:keyboard-return"
        )
      );
    } else {
      const mine = lastMove.color === student;
      // Nothing to explain on a book move or the only legal move.
      const worthExplaining =
        cls !== MoveClassification.Opening && cls !== MoveClassification.Forced;
      const whyBtn =
        canShowWhy && worthExplaining
          ? btn(
              isError ? "Show why" : "Show the idea",
              showWhy,
              "mdi:play-circle-outline"
            )
          : null;
      if (isError && bestUci && mine) {
        actions.push(btn("Retry", startRetry, "mdi:refresh", true));
        if (whyBtn) actions.push(whyBtn);
        actions.push(
          btn("Best move", () => showBest(idx), "mdi:lightbulb-on-outline")
        );
      }
      const theirBigError =
        !mine &&
        (cls === MoveClassification.Mistake ||
          cls === MoveClassification.Blunder) &&
        !!gameEval?.positions[idx]?.lines[0]?.pv.length &&
        !new Chess(lastMove.after).isGameOver();
      if (theirBigError) {
        actions.push(btn("Punish it", startPunish, "mdi:sword", true));
        actions.push(
          btn(
            "Best reply",
            () => showBest(idx + 1, idx),
            "mdi:lightbulb-on-outline"
          )
        );
      }
      const shownWhy = !!(isError && bestUci && mine);
      if (whyBtn && !shownWhy) actions.push(whyBtn);
      const k = keyMoments.indexOf(idx);
      if (k > 0)
        actions.push(
          btn(
            "Previous key moment",
            () => goTo(keyMoments[k - 1]),
            "mdi:skip-previous-outline"
          )
        );
      if (nextKey) {
        actions.push(
          btn("Next key moment", () => goTo(nextKey), "mdi:skip-next-outline")
        );
      } else if (k !== -1) {
        // The last key moment: say so, and offer the way back.
        text += ` That was your ${
          keyMoments.length === 1 ? "only" : "last"
        } key moment.`;
        actions.push(
          btn("Back to summary", () => goTo(0), "mdi:format-list-bulleted")
        );
      }
    }
  }

  const showAi = mode.kind === "normal" && !!lastMove && !!commentary;

  return (
    <>
      {outdated && mode.kind === "normal" && (
        <Alert
          severity="info"
          sx={{ mb: 1 }}
          action={
            <Button
              color="inherit"
              size="small"
              // Clearing the review looks for one made with the new settings,
              // or starts it.
              onClick={() => setGameEvalAtom(undefined)}
            >
              Analyze again
            </Button>
          }
        >
          This review was made with other engine settings. Analyze again so the
          moves you try are judged the same way.
        </Alert>
      )}
      {level === "advanced" &&
        !outdated &&
        !deepTipOff &&
        !!gameEval &&
        engineDepth < DEEP_DEPTH &&
        mode.kind === "normal" && (
          <Alert
            severity="info"
            sx={{ mb: 1 }}
            action={
              <Stack direction="row" spacing={0.5}>
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => {
                    setEngineDepth(DEEP_DEPTH);
                    setGameEvalAtom(undefined);
                  }}
                >
                  Analyze deeper
                </Button>
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => {
                    closeDeepTip();
                    setDeepTipOff(true);
                  }}
                >
                  Not now
                </Button>
              </Stack>
            }
          >
            At your level, a deeper check catches subtler mistakes: depth{" "}
            {DEEP_DEPTH} is slower but more thorough. For the strongest check,
            pick Stockfish 18 in Settings.
          </Alert>
        )}
      <Stack direction="row" spacing={1.25} alignItems="flex-start">
        <CoachAvatar
          mood={mood}
          meme={meme}
          bounceKey={`${board.fen()}|${mood}`}
          size={isPhone ? 52 : 72}
        />
        <Box
          aria-live="polite"
          sx={{
            position: "relative",
            flex: 1,
            minWidth: 0,
            p: 1.5,
            borderRadius: "14px",
            borderTopLeftRadius: "4px",
            bgcolor: "action.hover",
            border: 1,
            borderColor: "divider",
          }}
        >
          <Box
            // A line keeps one bubble while it plays: re-animating every step
            // would flicker the controls and drop the keyboard focus.
            key={
              mode.kind === "line"
                ? `line|${mode.startPly}|${mode.purpose}|${mode.moves[0]}`
                : `${board.fen()}|${mode.kind}`
            }
            sx={{
              animation: "coachIn 220ms ease-out",
              "@keyframes coachIn": {
                from: { opacity: 0, transform: "translateY(3px)" },
                to: { opacity: 1, transform: "none" },
              },
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }}
          >
            {title && (
              <Stack
                direction="row"
                alignItems="center"
                spacing={0.75}
                mb={0.4}
              >
                {mode.kind === "normal" && cls && lastMove && (
                  <Image
                    src={asset(`icons/${cls}.png`)}
                    alt=""
                    width={18}
                    height={18}
                  />
                )}
                <Typography fontWeight={600} fontSize="0.93rem">
                  {title}
                </Typography>
              </Stack>
            )}
            {text && (
              <Typography
                fontSize="0.9rem"
                color={title ? "text.secondary" : "text.primary"}
              >
                {text}
              </Typography>
            )}

            {showAi && ai.current?.status === "loading" && (
              <Stack direction="row" alignItems="center" spacing={1} mt={1}>
                <CircularProgress size={14} />
                <Typography fontSize="0.85rem" color="text.secondary">
                  Thinking…
                </Typography>
              </Stack>
            )}
            {showAi && ai.current?.status === "done" && (
              <Typography
                fontSize="0.9rem"
                mt={1}
                pt={1}
                sx={{ borderTop: 1, borderColor: "divider" }}
              >
                <CoachText text={ai.current.text} />
              </Typography>
            )}
            {showAi && ai.current?.status === "error" && (
              <Typography
                fontSize="0.82rem"
                color="error"
                mt={1}
                sx={{ wordBreak: "break-word" }}
              >
                {ai.current.text}{" "}
                <Link component={NextLink} href="/ai-settings">
                  Check AI settings
                </Link>
              </Typography>
            )}
            {showAi && ai.notConfigured && (
              <Typography fontSize="0.82rem" color="text.secondary" mt={1}>
                Connect an AI in{" "}
                <Link component={NextLink} href="/ai-settings">
                  AI settings
                </Link>{" "}
                and I can explain moves in more detail. Free options exist.
              </Typography>
            )}

            {mode.kind === "line" && line && !line.exploring && (
              <LineControls
                moves={lineMoves}
                step={line.step}
                playing={mode.playing}
                onStep={(n) => goStep(n)}
                onPlay={() => {
                  if (line.atEnd) {
                    goStep(0, true);
                    setMode({ ...mode, playing: true });
                  } else setMode({ ...mode, playing: !mode.playing });
                }}
              />
            )}
            {mode.kind === "line" && mode.aiKey && !line?.exploring && (
              <LineAiText
                explanation={ai.byKey(mode.aiKey)}
                configured={ai.configured}
              />
            )}

            {actions.length > 0 && (
              <Stack direction="row" flexWrap="wrap" gap={0.75} mt={1.25}>
                {actions}
              </Stack>
            )}
          </Box>
        </Box>
      </Stack>
    </>
  );
}

// The line's moves as clickable chips, and play / step buttons.
function LineControls({
  moves,
  step,
  playing,
  onStep,
  onPlay,
}: {
  moves: Move[];
  step: number;
  playing: boolean;
  onStep: (n: number) => void;
  onPlay: () => void;
}) {
  const atEnd = step >= moves.length;
  return (
    <Box mt={1}>
      <Stack
        direction="row"
        flexWrap="wrap"
        columnGap={0.5}
        rowGap={0.25}
        sx={{ fontSize: "0.85rem", fontVariantNumeric: "tabular-nums" }}
      >
        {moves.map((m, i) => {
          const n = Number(m.before.split(" ")[5]) || 1;
          const num =
            m.color === "w" ? `${n}.` : i === 0 ? `${n}...` : undefined;
          const current = i === step - 1;
          return (
            <Box
              key={i}
              component="button"
              type="button"
              onClick={() => onStep(i + 1)}
              aria-current={current ? "step" : undefined}
              sx={{
                font: "inherit",
                color: i < step ? "text.primary" : "text.secondary",
                fontWeight: current ? 700 : 400,
                bgcolor: current ? "action.selected" : "transparent",
                border: 0,
                borderRadius: "6px",
                px: 0.5,
                py: 0.1,
                cursor: "pointer",
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              {num && (
                <Box
                  component="span"
                  sx={{ color: "text.secondary", mr: 0.25 }}
                >
                  {num}
                </Box>
              )}
              {m.san}
            </Box>
          );
        })}
      </Stack>
      <Stack direction="row" alignItems="center" spacing={0.25} mt={0.5}>
        <IconButton
          size="small"
          aria-label="Start of the line"
          onClick={() => onStep(0)}
          disabled={step === 0}
        >
          <Icon icon="mdi:skip-previous" />
        </IconButton>
        <IconButton
          size="small"
          aria-label="Previous move in the line"
          onClick={() => onStep(step - 1)}
          disabled={step === 0}
        >
          <Icon icon="mdi:chevron-left" />
        </IconButton>
        <IconButton
          size="small"
          aria-label={
            playing ? "Pause" : atEnd ? "Replay the line" : "Play the line"
          }
          onClick={onPlay}
        >
          <Icon
            icon={playing ? "mdi:pause" : atEnd ? "mdi:replay" : "mdi:play"}
          />
        </IconButton>
        <IconButton
          size="small"
          aria-label="Next move in the line"
          onClick={() => onStep(step + 1)}
          disabled={atEnd}
        >
          <Icon icon="mdi:chevron-right" />
        </IconButton>
        <Typography fontSize="0.75rem" color="text.secondary" pl={0.75}>
          You can also play your own moves on the board.
        </Typography>
      </Stack>
    </Box>
  );
}

// The AI's words for the move whose line is on the board.
function LineAiText({
  explanation,
  configured,
}: {
  explanation?: { status: "loading" | "done" | "error"; text?: string };
  configured: boolean;
}) {
  if (!configured)
    return (
      <Typography fontSize="0.8rem" color="text.secondary" mt={1}>
        Want it in words too? Connect an AI in{" "}
        <Link component={NextLink} href="/ai-settings">
          AI settings
        </Link>
        . Free options exist.
      </Typography>
    );
  if (!explanation) return null;
  if (explanation.status === "loading")
    return (
      <Stack direction="row" alignItems="center" spacing={1} mt={1}>
        <CircularProgress size={14} />
        <Typography fontSize="0.85rem" color="text.secondary">
          Thinking…
        </Typography>
      </Stack>
    );
  if (explanation.status === "error")
    return (
      <Typography fontSize="0.82rem" color="error" mt={1}>
        {explanation.text}{" "}
        <Link component={NextLink} href="/ai-settings">
          Check AI settings
        </Link>
      </Typography>
    );
  return (
    <Typography
      fontSize="0.9rem"
      mt={1}
      pt={1}
      sx={{ borderTop: 1, borderColor: "divider" }}
    >
      <CoachText text={explanation.text ?? ""} />
    </Typography>
  );
}
