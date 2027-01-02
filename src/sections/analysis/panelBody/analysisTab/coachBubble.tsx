// The talking coach: a mascot and a speech bubble that comments on every move,
// with Retry, Best move, Show why (the line played out on the board, plus the
// AI's words when one is set up) and a walk through the key moments.
import { asset } from "@/lib/asset";
import CoachAvatar from "@/components/coachAvatar";
import SpeechBubble from "@/components/speechBubble";
import CoachText, { plainText } from "@/components/coachText";
import CoachVoice from "@/components/coachVoice";
import { useChessActions } from "@/hooks/useChessActions";
import {
  CoachMeme,
  CoachMood,
  ERROR_CLASSES,
  getCommentary,
  reviewGame,
  bestMoveReason,
} from "@/lib/commentary";
import { isDrawByRuleAt, uciMoveParams } from "@/lib/chess";
import { playUci } from "@/lib/boardFacts";
import { ENGINE_FAILED, moveClassificationLabels } from "@/constants";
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
import { closeDeepTip, DEEP_DEPTH, deepTipClosed } from "@/lib/coachLevel";
import {
  boardAtom,
  coachArrowsAtom,
  currentPositionAtom,
  engineDepthAtom,
  engineNameAtom,
  evaluationProgressAtom,
  engineFailedAtom,
  reviewFailedAtom,
  gameAtom,
  gameEvalAtom,
  showBestMoveArrowAtom,
} from "../../states";
import { useMoveExplanation } from "./explainMove";
import { useKeyMoments } from "../../hooks/useKeyMoments";
import { useMemories } from "../../hooks/useMemories";
import { useStudentInfo } from "../../hooks/useStudentSide";
import { usePlayFromHere } from "../../playFromHere";
import MyGameToggle from "./myGameToggle";
import BestMoveRow from "./bestMoveRow";
import { useCoachLevel } from "../../hooks/useCoachLevel";
import { buildLine, countFrom, describeMove, summarizeLine } from "./coachLine";
import {
  coachModeAtom,
  isRetryingAtom,
  toUci,
  useLinePlayer,
  useRetryJudge,
} from "./coachModes";

// children: what else shows under the coach (loading a game).
export default function CoachBubble({ children }: { children?: ReactNode }) {
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const [gameEval, setGameEvalAtom] = useAtom(gameEvalAtom);
  // The review was made with other engine settings than the ones set now:
  // moves you try are then judged differently from the game's own moves.
  const engineName = useAtomValue(engineNameAtom);
  const [engineDepth, setEngineDepth] = useAtom(engineDepthAtom);
  const reviewSettings = gameEval?.settings;
  const outdated =
    !!reviewSettings &&
    (reviewSettings.engine !== engineName ||
      reviewSettings.depth !== engineDepth);
  const position = useAtomValue(currentPositionAtom);
  const progress = useAtomValue(evaluationProgressAtom);
  const reviewFailed = useAtomValue(reviewFailedAtom);
  const engineFailed = useAtomValue(engineFailedAtom);
  const setShowArrow = useSetAtom(showBestMoveArrowAtom);
  const setCoachArrows = useSetAtom(coachArrowsAtom);
  const [mode, setMode] = useAtom(coachModeAtom);
  const retrying = useAtomValue(isRetryingAtom);
  const { goToMove } = useChessActions(boardAtom);
  const setBoard = useSetAtom(boardAtom);
  const ai = useMoveExplanation();
  const { playInstead } = usePlayFromHere();
  const isPhone = useMediaQuery(useTheme().breakpoints.down("sm"));

  const { side: student, watching } = useStudentInfo();
  const level = useCoachLevel();
  // A strong player gets one suggestion to review deeper.
  const [deepTipOff, setDeepTipOff] = useState(deepTipClosed);
  const gameMoves = useMemo(() => game.history({ verbose: true }), [game]);
  const boardMoves = board.history({ verbose: true });
  const idx = position.currentMoveIdx; // undefined when off the game's moves

  const keyMoments = useKeyMoments();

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

  // What he says about each move of the game, and about a move you try out.
  const comments = useMemo(() => {
    if (!gameEval || !gameMoves.length) return [];
    const fens = [gameMoves[0].before, ...gameMoves.map((m) => m.after)];
    // With a winner recorded, nobody claimed that draw.
    const won = ["1-0", "0-1"].includes(game.getHeaders().Result ?? "");
    const rule = won ? null : isDrawByRuleAt(fens, fens.length - 1);
    return reviewGame({
      moves: gameMoves,
      positions: gameEval.positions,
      student,
      level,
      drawRule: rule === "repetition" || rule === "fifty" ? rule : undefined,
    });
  }, [game, gameEval, gameMoves, student, level]);

  // And what it reminds him of, from your earlier games.
  const memories = useMemories(comments);

  // The coach's summary of the whole game, shown at the start.
  const story = useMemo(() => {
    if (!gameEval || gameEval.positions.length !== gameMoves.length + 1)
      return undefined;
    try {
      return watching
        ? buildWatchedStory(game, gameEval)
        : buildGameStory(game, gameEval, student, memories.story);
    } catch {
      return undefined;
    }
  }, [game, gameEval, gameMoves.length, student, watching, memories]);

  const commentary = useMemo(() => {
    if (!lastMove || !position.lastEval || !position.eval) return undefined;
    if (idx !== undefined) return comments[idx - 1];
    return getCommentary({
      fenBefore: lastMove.before,
      uci: toUci(lastMove),
      classification: position.eval.moveClassification,
      linesBefore: position.lastEval.lines,
      lineAfter: position.eval.lines[0],
      isStudent: lastMove.color === student,
      level,
    });
  }, [
    lastMove,
    position.lastEval,
    position.eval,
    idx,
    comments,
    student,
    level,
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
    const played = gameMoves[fromIdx - 1];
    const now = gameEval?.positions[fromIdx];
    startLine({
      idx: fromIdx,
      startPly: fromIdx - 1,
      purpose: "best",
      moves: best.pv,
      lineEval: { cp: best.cp, mate: best.mate },
      title: yours
        ? `${first.san} was the best move.`
        : `${first.san} was ${first.color === "w" ? "White" : "Black"}'s best move.`,
      intro: bestMoveReason({
        fenBefore: before,
        lines: gameEval!.positions[fromIdx - 1].lines,
        isStudent: yours,
        earlier: gameMoves.slice(0, fromIdx - 1),
        played: played && {
          uci: toUci(played),
          classification: now?.moveClassification,
          lineAfter: now?.lines[0],
        },
      }),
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
  let title: string | undefined;
  let text: string | undefined;
  let waiting = false; // these words will be gone in a moment
  let voiced: (string | undefined)[] | undefined; // when not title and text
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
      startIcon={icon && !isPhone ? <Icon icon={icon} /> : undefined}
      onClick={onClick}
      sx={{ py: 0.25, px: isPhone ? 1 : 1.25, fontSize: "0.8rem", minWidth: 0 }}
    >
      {label}
    </Button>
  );

  if (!gameEval) {
    mood = progress > 0 ? "thinking" : "happy";
    waiting = progress > 0;
    text =
      progress > 0
        ? `I'm going through your game… ${Math.round(progress)}%`
        : engineFailed
          ? `${ENGINE_FAILED} Then press Analyze to try again.`
          : reviewFailed
            ? "Sorry, something went wrong and I couldn't finish. Press Analyze to try again."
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
      waiting = true;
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
      text = commentary?.text
        ? `${lastMove?.san}: ${commentary.text}`
        : "Play any moves you like. I'll follow along, and the Engine tab shows the best moves.";
      actions.push(
        btn("Back to the line", () => goStep(line.step), "mdi:undo", true)
      );
      actions.push(btn("Back to game", back, "mdi:keyboard-return"));
    } else {
      const step = line.step;
      const startFen = countFrom(
        gameMoves,
        mode.startPly,
        lineMoves,
        mode.purpose
      );
      mood = line.atEnd && mode.erred ? "thinking" : "happy";
      title = mode.title;
      const move =
        step > 0
          ? describeMove(lineMoves[step - 1], student, mode.studentDefends)
          : undefined;
      let summary =
        line.atEnd && startFen
          ? summarizeLine(
              startFen,
              lineMoves,
              student,
              mode.purpose,
              mode.lineEval
            )
          : "";
      if (mode.purpose === "best") {
        // The reason stays up while the move is played, and ends the line.
        if (/\bwins?\b|winning/.test(mode.intro))
          summary = summary.replace(/^In the end you win.*/, "");
        text = line.atEnd
          ? `${mode.intro} ${summary}`.trim()
          : step <= 1
            ? mode.intro
            : move;
        // Said once: the reason isn't read again at the end.
        voiced = [
          title,
          mode.intro,
          line.atEnd ? summary : step > 1 ? move : undefined,
        ];
      } else text = move ? `${move} ${summary}`.trim() : mode.intro;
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
  } else if (lastMove && !commentary) {
    mood = "thinking";
    waiting = true;
    text = "Let me look at this position…";
  } else if (lastMove && commentary) {
    mood = commentary.mood;
    meme = commentary.meme;
    title = cls
      ? `${lastMove.san} is ${moveClassificationLabels[cls]}`
      : lastMove.san;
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
      if (memories.move?.ply === idx) text += ` ${memories.move.text}`;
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
        actions.push(btn("Retry", startRetry, "mdi:refresh"));
        if (whyBtn) actions.push(whyBtn);
        actions.push(
          btn("Take back and play", playInstead, "mdi:chess-knight")
        );
      }
      const theirBigError =
        !mine &&
        (cls === MoveClassification.Mistake ||
          cls === MoveClassification.Blunder) &&
        !!gameEval?.positions[idx]?.lines[0]?.pv.length &&
        !new Chess(lastMove.after).isGameOver();
      if (theirBigError) {
        actions.push(btn("Punish it", startPunish, "mdi:sword"));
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
      if (nextKey) {
        actions.push(
          btn("Next key moment", () => goTo(nextKey), "mdi:skip-next-outline")
        );
      } else if (k !== -1) {
        // The last key moment: say so, and offer the way back.
        text += ` That was your ${
          keyMoments.length === 1 ? "only" : "last"
        } key moment.`;
        // On the last move the big button already does this.
        if (idx < gameMoves.length)
          actions.push(
            btn("Back to summary", () => goTo(0), "mdi:format-list-bulleted")
          );
      }
    }
  }

  const showAi = mode.kind === "normal" && !!lastMove && !!commentary;

  const aiWords =
    showAi && ai.current?.status === "done" ? ai.current.text : undefined;

  const buttons = actions.length > 0 && (
    <Stack direction="row" flexWrap="wrap" gap={0.75} mt={isPhone ? 1 : 1.25}>
      {actions}
    </Stack>
  );

  const lineNotes = mode.kind === "line" && line && !line.exploring && (
    <Box role="status">
      <Typography fontSize="0.75rem" color="text.secondary" mt={0.75}>
        You can also play your own moves on the board.
      </Typography>
      {mode.aiKey && (
        <LineAiText
          explanation={ai.byKey(mode.aiKey)}
          configured={ai.configured}
        />
      )}
    </Box>
  );

  // The best move at the ply on the board, shown between game moves.
  const reviewed =
    !!gameEval && gameEval.positions.length === gameMoves.length + 1;
  const bestHere =
    reviewed && idx
      ? playUci(
          gameMoves[idx - 1].before,
          gameEval.positions[idx - 1].lines[0]?.pv[0]
        )
      : undefined;
  const rowOff = !bestHere || mode.kind === "line" || retrying;

  const bubble = (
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
      <Stack
        direction="row"
        spacing={isPhone ? 1 : 1.25}
        alignItems="flex-start"
      >
        <Stack spacing={0.5} alignItems="center">
          <CoachAvatar
            mood={mood}
            meme={meme}
            bounceKey={`${board.fen()}|${mood}`}
            size={isPhone ? 46 : 72}
          />
          <CoachVoice
            lines={
              waiting
                ? []
                : (voiced ?? [title, text, aiWords && plainText(aiWords)])
            }
          />
        </Stack>
        <SpeechBubble aria-live="polite" p={isPhone ? 1.25 : 1.5}>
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
                mb={0.5}
              >
                {mode.kind === "normal" && cls && lastMove && (
                  <Image
                    src={asset(`icons/${cls}.png`)}
                    alt=""
                    width={18}
                    height={18}
                  />
                )}
                <Typography fontWeight={600} fontSize="0.95rem">
                  {title}
                </Typography>
              </Stack>
            )}
            {text && (
              <Typography
                fontSize="0.875rem"
                lineHeight={isPhone ? 1.38 : undefined}
                color={title ? "text.secondary" : "text.primary"}
              >
                {text}
              </Typography>
            )}

            {showAi && ai.current?.status === "loading" && (
              <Stack direction="row" alignItems="center" spacing={1} mt={1}>
                <CircularProgress size={14} />
                <Typography fontSize="0.875rem" color="text.secondary">
                  Thinking…
                </Typography>
              </Stack>
            )}
            {showAi && ai.current?.status === "done" && (
              <Typography
                fontSize="0.875rem"
                mt={1}
                pt={1}
                sx={{ borderTop: 1, borderColor: "divider" }}
              >
                <CoachText text={ai.current.text} />
              </Typography>
            )}
            {showAi && ai.current?.status === "error" && (
              <Typography
                fontSize="0.8rem"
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
              <Typography fontSize="0.8rem" color="text.secondary" mt={1}>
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
                onStep={goStep}
                onPlay={() => {
                  if (line.atEnd) {
                    goStep(0, true);
                    setMode({ ...mode, playing: true });
                  } else setMode({ ...mode, playing: !mode.playing });
                }}
              />
            )}
            {!isPhone && lineNotes}

            {!isPhone && buttons}
            {mode.kind === "normal" && boardMoves.length === 0 && (
              <MyGameToggle />
            )}
          </Box>
        </SpeechBubble>
      </Stack>
      {/* On a phone the whole width, so they fit on one line, and before the
          notes, so they stay in sight. */}
      {isPhone && buttons}
      {isPhone && lineNotes}
    </>
  );

  return (
    <Stack
      sx={{
        minHeight: { xs: 150, md: 216 },
        flexShrink: { xs: 0, md: 1 },
      }}
    >
      {/* Long words scroll here on a big screen, so the rest stays put. */}
      <Box sx={{ flex: "1 1 auto", minHeight: 0, overflowY: { md: "auto" } }}>
        {bubble}
        {children}
      </Box>
      {reviewed && (
        <BestMoveRow
          move={bestHere}
          played={!!idx && bestHere?.lan === gameMoves[idx - 1]?.lan}
          off={rowOff}
          onWhy={() => idx && showBest(idx)}
        />
      )}
    </Stack>
  );
}

// The line's moves as clickable chips, and a play button. Back and Next
// under the panel step through it.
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
        alignItems="center"
        columnGap={0.5}
        rowGap={0.25}
        sx={{ fontSize: "0.875rem", fontVariantNumeric: "tabular-nums" }}
      >
        <IconButton
          size="small"
          sx={{ p: 0.25 }}
          aria-label={
            playing ? "Pause" : atEnd ? "Replay the line" : "Play the line"
          }
          onClick={onPlay}
        >
          <Icon
            icon={playing ? "mdi:pause" : atEnd ? "mdi:replay" : "mdi:play"}
          />
        </IconButton>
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
                py: 0,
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
        <Typography fontSize="0.875rem" color="text.secondary">
          Thinking…
        </Typography>
      </Stack>
    );
  if (explanation.status === "error")
    return (
      <Typography fontSize="0.8rem" color="error" mt={1}>
        {explanation.text}{" "}
        <Link component={NextLink} href="/ai-settings">
          Check AI settings
        </Link>
      </Typography>
    );
  return (
    <Typography
      fontSize="0.875rem"
      mt={1}
      pt={1}
      sx={{ borderTop: 1, borderColor: "divider" }}
    >
      <CoachText text={explanation.text ?? ""} />
    </Typography>
  );
}
