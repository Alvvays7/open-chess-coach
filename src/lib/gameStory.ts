// The coach's few-line summary of a whole game, shown before you step
// through the moves. Built from the engine review only, so it needs no AI.
import { Chess } from "chess.js";
import { GameEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { buildGameReport, formatMoveLabel } from "@/lib/gameReport";
import { CoachMood, getMistakeTags, TAG_NAMES } from "@/lib/commentary";
import { getLineWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { startsFromSetup } from "./chess";

export interface GameStory {
  mood: CoachMood;
  title: string;
  lines: string[];
  turningPly?: number; // the move to jump to for "Turning point"
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const buildGameStory = (
  game: Chess,
  gameEval: GameEval,
  student: "w" | "b"
): GameStory => {
  const report = buildGameReport(game, gameEval, student);
  const accRaw =
    student === "w" ? gameEval.accuracy.white : gameEval.accuracy.black;
  const acc = Math.round(accRaw);
  const res = game.getHeaders().Result;
  const result =
    res === "1/2-1/2"
      ? "draw"
      : res === "1-0"
        ? student === "w"
          ? "win"
          : "loss"
        : res === "0-1"
          ? student === "b"
            ? "win"
            : "loss"
          : "unknown";

  const lines: string[] = [];

  // How it ended, when the board says more than the result: stalemate (often
  // a won game thrown away) or too few pieces left to mate.
  const moves = game.history({ verbose: true });
  const last = moves.at(-1);
  const end = last ? new Chess(last.after) : undefined;
  const opp = student === "w" ? "Black" : "White";
  let stalemate: "threw" | "saved" | "plain" | undefined;
  if (end?.isStalemate() && last) {
    const before = gameEval.positions[moves.length - 1]?.lines[0];
    let moverWin = 50;
    try {
      if (before) {
        const w = getLineWinPercentage(before);
        moverWin = last.color === "w" ? w : 100 - w;
      }
    } catch {
      // no evaluation: treat it as level
    }
    stalemate =
      moverWin < 65 ? "plain" : last.color === student ? "threw" : "saved";
  }

  // 1. Result
  lines.push(
    stalemate === "threw"
      ? `A draw by stalemate, with ${acc}% accuracy. You were winning, but your last move left ${opp} with no legal moves.`
      : stalemate === "saved"
        ? `A draw by stalemate, with ${acc}% accuracy. You were losing, but ${opp} left you with no legal moves.`
        : stalemate === "plain"
          ? `A draw by stalemate, with ${acc}% accuracy.`
          : end?.isInsufficientMaterial()
            ? `A draw, with ${acc}% accuracy: neither side had enough pieces left to checkmate.`
            : result === "win"
              ? `You won with ${acc}% accuracy.`
              : result === "loss"
                ? `You lost this one, with ${acc}% accuracy.`
                : result === "draw"
                  ? `A draw, with ${acc}% accuracy.`
                  : `You played with ${acc}% accuracy.`
  );

  // 2. Opening (not for a game started from a set-up position, such as an
  // endgame drill: there was no opening)
  if (!startsFromSetup(game)) {
    const opening = [...gameEval.positions]
      .reverse()
      .find((p) => p.opening)
      ?.opening?.split(":")[0];
    const openingName = opening ? `the ${opening}` : "the opening";
    lines.push(
      report.phaseLoss.opening < 15
        ? `You came out of ${openingName} in good shape.`
        : `You lost ground early, in ${openingName}.`
    );
  }

  // 3. Turning point: the student's costliest move
  const worst = report.keyMoments[0];
  let turningPly: number | undefined;
  if (worst && worst.winLoss >= 10) {
    turningPly = worst.idx;
    const mv = game.history({ verbose: true })[worst.idx - 1];
    const tags = mv
      ? getMistakeTags({
          fenBefore: worst.fenBefore,
          uci: mv.from + mv.to + (mv.promotion ?? ""),
          linesBefore: gameEval.positions[worst.idx - 1]?.lines ?? [],
          lineAfter: gameEval.positions[worst.idx]?.lines[0],
        })
      : [];
    const tag = tags.find((t) => t !== "missed-quiet") ?? tags[0];
    const label = formatMoveLabel(worst);
    lines.push(
      tag === "missed-quiet" && worst.bestSan
        ? `The turning point was ${label}, where ${worst.bestSan} was much stronger.`
        : tag
          ? `The turning point was ${label}, where you ${lower(TAG_NAMES[tag])}.`
          : `The turning point was ${label}. ${worst.bestSan ?? "Another move"} was the move.`
    );
  } else {
    lines.push("No big mistakes this game. Nice and clean!");
  }

  // 4. Best moment, or chances the student let go
  const mine = report.moves.filter((m) => m.color === student);
  const brilliant = mine.find(
    (m) => m.classification === MoveClassification.Splendid
  );
  const great = mine.find(
    (m) => m.classification === MoveClassification.Perfect
  );
  const missed = report.missedChances.length;
  if (brilliant) {
    lines.push(`Your best moment: ${formatMoveLabel(brilliant)}, brilliant!`);
  } else if (missed > 0) {
    lines.push(
      `Your opponent gave you ${missed} chance${missed > 1 ? "s" : ""} you didn't take.`
    );
  } else if (great) {
    lines.push(
      `Great find with ${formatMoveLabel(great)}, the only good move there.`
    );
  }

  const bigError = !!worst && worst.winLoss >= 20;
  const mood: CoachMood =
    stalemate === "threw"
      ? "thinking"
      : stalemate === "saved"
        ? "excited"
        : result === "win"
          ? acc >= 85
            ? "excited"
            : "happy"
          : result === "loss"
            ? bigError
              ? "worried"
              : "thinking"
            : "neutral";

  const title =
    stalemate === "threw"
      ? "So close: stalemate!"
      : stalemate === "saved"
        ? "Saved by stalemate!"
        : result === "win"
          ? acc >= 85
            ? "Great game!"
            : "Nice win!"
          : result === "loss"
            ? "Tough one. Let's learn from it."
            : result === "draw"
              ? bigError
                ? "A hard-fought draw."
                : "A solid draw."
              : "Here's how the game went.";

  return { mood, title, lines, turningPly };
};
