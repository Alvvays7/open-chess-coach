// The talking coach: a mascot and a speech bubble that comments on every move,
// with Best move, Retry, Why? (AI) and a walk through the key moments.
import { asset } from "@/lib/asset";
import CoachAvatar from "@/components/coachAvatar";
import CoachText from "@/components/coachText";
import { useChessActions } from "@/hooks/useChessActions";
import {
  CoachMeme,
  CoachMood,
  ERROR_CLASSES,
  getCommentary,
  isGoodRetry,
} from "@/lib/commentary";
import { moveLineUciToSan, uciMoveParams } from "@/lib/chess";
import { shareOpenAtom } from "./shareGame";
import { buildGameStory } from "@/lib/gameStory";
import { MoveClassification } from "@/types/enums";
import { playSoundFromMove } from "@/lib/sounds";
import { Chess, Move } from "chess.js";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  CircularProgress,
  Link,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import Image from "next/image";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { ReactNode, useEffect, useMemo } from "react";
import {
  boardAtom,
  boardOrientationAtom,
  currentPositionAtom,
  evaluationProgressAtom,
  gameAtom,
  gameEvalAtom,
  showBestMoveArrowAtom,
} from "../../states";
import { useMoveExplanation } from "./explainMove";
import { moveClassificationLabels } from "./moveInfo";

type CoachMode =
  | { kind: "normal" }
  | {
      kind: "retry";
      idx: number; // ply of the move being retried
      fenBefore: string;
      color: "w" | "b";
      result?: "wrong" | "correct";
      tries: number;
      answerSan?: string;
      // Punish it: find the best reply to the opponent's mistake, instead of
      // a better version of your own move.
      punish?: boolean;
    }
  | { kind: "best"; idx: number; bestSan: string; line: string };

const coachModeAtom = atom<CoachMode>({ kind: "normal" });

// True while the student is looking for a better move: hide anything that gives it away.
export const isRetryingAtom = atom((get) => {
  const mode = get(coachModeAtom);
  return mode.kind === "retry" && mode.result !== "correct";
});

const KEY_CLASSES = [
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];

const toUci = (m: { from: string; to: string; promotion?: string }) =>
  m.from + m.to + (m.promotion ?? "");

export default function CoachBubble() {
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const position = useAtomValue(currentPositionAtom);
  const orientation = useAtomValue(boardOrientationAtom);
  const progress = useAtomValue(evaluationProgressAtom);
  const setShowArrow = useSetAtom(showBestMoveArrowAtom);
  const [mode, setMode] = useAtom(coachModeAtom);
  const { goToMove } = useChessActions(boardAtom);
  const setBoard = useSetAtom(boardAtom);
  const ai = useMoveExplanation();
  const setShareOpen = useSetAtom(shareOpenAtom);
  const router = useRouter();
  const isPhone = useMediaQuery(useTheme().breakpoints.down("sm"));

  const student = orientation ? "w" : "b";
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
  };

  // A new game resets the coach.
  useEffect(() => {
    setMode({ kind: "normal" });
    setShowArrow(true);
  }, [game, setMode, setShowArrow]);

  // Retry: check the move the student plays on the board.
  useEffect(() => {
    if (mode.kind === "normal") return undefined;
    const n = boardMoves.length;
    const target = mode.idx;
    if (n < target - 1 || n > target + (mode.kind === "best" ? 8 : 0)) {
      // the student navigated away
      exitMode();
      return undefined;
    }
    if (mode.kind !== "retry" || mode.result === "correct") return undefined;
    const last = boardMoves.at(-1);
    if (n !== target || !last || last.before !== mode.fenBefore)
      return undefined;

    const lines = gameEval?.positions[target - 1]?.lines ?? [];
    if (isGoodRetry(toUci(last), lines, mode.color)) {
      setMode({ ...mode, result: "correct", answerSan: last.san });
      setShowArrow(true);
      return undefined;
    } else {
      setMode({ ...mode, result: "wrong", tries: mode.tries + 1 });
      const t = setTimeout(() => goToMove(target - 1, game), 650);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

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
      return buildGameStory(game, gameEval, student);
    } catch {
      return undefined;
    }
  }, [game, gameEval, gameMoves.length, student]);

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
    });
  }, [lastMove, position.lastEval, position.eval, student]);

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

  const showBest = (fromIdx: number) => {
    const before = gameEval?.positions[fromIdx - 1];
    const best = before?.lines[0];
    if (!best?.pv.length) return;
    // rebuild the board at the position before the move, then play the best move
    const next = new Chess();
    next.loadPgn(game.pgn());
    while (next.history().length > fromIdx - 1) next.undo();
    const toSan = moveLineUciToSan(next.fen());
    const sans = best.pv.slice(0, 5).map(toSan);
    let played: Move | null = null;
    try {
      played = next.move(uciMoveParams(best.pv[0]));
    } catch {
      return;
    }
    setShowArrow(true);
    setBoard(next);
    playSoundFromMove(played);
    setMode({
      kind: "best",
      idx: fromIdx,
      bestSan: sans[0],
      line: sans.slice(1).join(" "),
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
      text = mode.punish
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
    } else if (mode.punish) {
      mood = mode.result === "wrong" ? "thinking" : "happy";
      title =
        mode.result === "wrong"
          ? "Not quite. Try again."
          : "Your turn: punish it";
      text = `${student === "w" ? "Black" : "White"} just slipped. Find the strongest reply for ${student === "w" ? "White" : "Black"} and play it on the board.`;
      actions.push(
        btn("Show answer", () => showBest(mode.idx), "mdi:lightbulb-on-outline")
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
  } else if (mode.kind === "best") {
    mood = "happy";
    title = `${mode.bestSan} was the best move.`;
    text = mode.line ? `The engine continues ${mode.line}.` : null;
    actions.push(
      btn(
        "Back to game",
        () => goTo(Math.min(mode.idx, gameMoves.length)),
        "mdi:undo",
        true
      )
    );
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
    if (story)
      actions.push(btn("Share", () => setShareOpen(true), "mdi:share-variant"));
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
      actions.push(
        btn(
          "Back to game",
          () => goTo(Math.min(boardMoves.length, gameMoves.length)),
          "mdi:undo"
        )
      );
    } else {
      const mine = lastMove.color === student;
      if (isError && bestUci && mine) {
        actions.push(btn("Retry", startRetry, "mdi:refresh", true));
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
          btn("Best reply", () => showBest(idx + 1), "mdi:lightbulb-on-outline")
        );
      }
      // Nothing to explain on a book move or the only legal move.
      const worthExplaining =
        cls !== MoveClassification.Opening && cls !== MoveClassification.Forced;
      if (ai.notConfigured && worthExplaining) {
        actions.push(
          btn(
            "Set up AI",
            () => router.push("/ai-settings"),
            "mdi:creation-outline"
          )
        );
      } else if (
        ai.canExplain &&
        worthExplaining &&
        ai.current?.status !== "done" &&
        ai.current?.status !== "loading"
      ) {
        actions.push(
          btn("Why?", () => ai.explain(commentary.text), "mdi:creation-outline")
        );
      }
      if (nextKey) {
        actions.push(
          btn("Next key moment", () => goTo(nextKey), "mdi:skip-next-outline")
        );
      }
    }
  }

  const showAi = mode.kind === "normal" && !!lastMove && !!commentary;

  return (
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
          key={`${board.fen()}|${mode.kind}`}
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
            <Stack direction="row" alignItems="center" spacing={0.75} mb={0.4}>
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

          {actions.length > 0 && (
            <Stack direction="row" flexWrap="wrap" gap={0.75} mt={1.25}>
              {actions}
            </Stack>
          )}
        </Box>
      </Box>
    </Stack>
  );
}
