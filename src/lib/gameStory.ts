// The coach's few-line summary of a whole game, shown before you step
// through the moves. Built from the engine review only, so it needs no AI.
import { Chess } from "chess.js";
import { GameEval } from "@/types/eval";
import type { Memory } from "@/lib/memory";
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
  student: "w" | "b",
  memory?: Memory // what he remembers from your earlier games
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

  // How a decided game ended, when the headers say: a resignation or the
  // clock, rather than checkmate. Lichess writes "Time forfeit"; Chess.com
  // and this app write "… won by resignation" / "… won on time".
  const term = (game.getHeaders().Termination ?? "").toLowerCase();
  const byResign = /resign/.test(term);
  const onTime = /on time|time forfeit|timeout/.test(term);
  // The student's chances in the final position (50 when unknown)
  let endWin = 50;
  try {
    const finalLine = gameEval.positions.at(-1)?.lines[0];
    if (finalLine) {
      const w = getLineWinPercentage(finalLine);
      endWin = student === "w" ? w : 100 - w;
    }
  } catch {
    // no evaluation: treat it as level
  }
  const lossText = byResign
    ? `You resigned, with ${acc}% accuracy.${endWin >= 40 ? " You could have played on, you know. It wasn't lost yet." : ""}`
    : onTime
      ? `You lost on time, with ${acc}% accuracy.${endWin >= 60 ? " You were winning when the clock ran out." : ""}`
      : `You lost this one, with ${acc}% accuracy.`;
  const winText = byResign
    ? `You won with ${acc}% accuracy: your opponent resigned.`
    : onTime
      ? `You won on time, with ${acc}% accuracy.`
      : `You won with ${acc}% accuracy.`;

  // Nobody has to claim these draws: with a winner recorded, the game went on.
  const decided = result === "win" || result === "loss";
  const repeated = !decided && game.isThreefoldRepetition();
  const fiftyMoves = !decided && game.isDrawByFiftyMoves();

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
            : repeated
              ? `A draw by repetition, with ${acc}% accuracy.`
              : fiftyMoves
                ? `A draw by the 50-move rule, with ${acc}% accuracy.`
                : result === "win"
                  ? winText
                  : result === "loss"
                    ? lossText
                    : result === "draw"
                      ? `A draw, with ${acc}% accuracy.`
                      : `You played with ${acc}% accuracy.`
  );
  // It takes the place of a line that says less.
  const noBigMistake = memory?.kind === "cleaner";
  if (memory && !noBigMistake) lines.push(memory.text);

  // 2. Opening (not for a game started from a set-up position, such as an
  // endgame drill: there was no opening)
  if (!startsFromSetup(game)) {
    const opening = [...gameEval.positions]
      .reverse()
      .find((p) => p.opening)
      ?.opening?.split(":")[0];
    const openingName = opening ? `the ${opening}` : "the opening";
    const fine = report.phaseLoss.opening < 15;
    if (!fine || !memory || noBigMistake)
      lines.push(
        fine
          ? `The opening went fine for you${opening ? `: that was ${openingName}` : ""}.`
          : `You had a hard time in the opening${opening ? `, ${openingName}` : ""}.`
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
        ? `The move to look at again is ${label}. ${worst.bestSan} was a lot better there.`
        : tag
          ? `The move to look at again is ${label}: you ${lower(TAG_NAMES[tag])}.`
          : `The move to look at again is ${label}. ${worst.bestSan ?? "Another move"} was better there.`
    );
  } else {
    lines.push(
      memory && noBigMistake
        ? memory.text
        : result === "loss"
          ? "You didn't make one big mistake, so don't be hard on yourself."
          : "Not one big mistake, and that's something to be proud of."
    );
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
    lines.push(`I loved ${formatMoveLabel(brilliant)}. That was brilliant!`);
  } else if (missed > 0) {
    lines.push(
      `Your opponent also slipped ${["", "once", "twice"][missed] ?? `${missed} times`} without you noticing. I'll show you where.`
    );
  } else if (great) {
    lines.push(
      `I liked ${formatMoveLabel(great)}: nothing else was as good there.`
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

// The summary for a game you're watching (a famous game, a link someone
// shared): about White and Black, not "you", until you say which side you were.
// A player's name from the headers, or "White" / "Black".
export const playerName = (game: Chess, c: "w" | "b") => {
  const h = game.getHeaders();
  const n = c === "w" ? h.White : h.Black;
  return n && n.trim() && n !== "?" ? n : c === "w" ? "White" : "Black";
};

// How the game ended, about neither side in particular: "Hal won by
// checkmate.", "Gus won on time.", "A draw by repetition." ("" if unknown)
export const neutralOutcome = (game: Chess): string => {
  const white = playerName(game, "w");
  const black = playerName(game, "b");
  const res = game.getHeaders().Result;
  const last = game.history({ verbose: true }).at(-1);
  const end = last ? new Chess(last.after) : undefined;
  const term = (game.getHeaders().Termination ?? "").toLowerCase();

  if (end?.isCheckmate()) {
    return `${end.turn() === "w" ? black : white} won by checkmate.`;
  }
  if (end?.isStalemate()) return "It ended in stalemate.";
  if (end?.isInsufficientMaterial())
    return "A draw: neither side had enough pieces left to checkmate.";
  if (res === "1-0" || res === "0-1") {
    const [winner, loser] = res === "1-0" ? [white, black] : [black, white];
    if (/resign/.test(term)) return `${winner} won: ${loser} resigned.`;
    if (/on time|time forfeit|timeout/.test(term))
      return `${winner} won on time.`;
    return `${winner} won.`;
  }
  if (game.isThreefoldRepetition()) return "A draw by repetition.";
  if (game.isDrawByFiftyMoves()) return "A draw by the 50-move rule.";
  return res === "1/2-1/2" ? "A draw." : "";
};

export const buildWatchedStory = (
  game: Chess,
  gameEval: GameEval
): GameStory => {
  const res = game.getHeaders().Result;

  // Accuracy isn't repeated here: the two accuracy cards show it.
  const lines: string[] = [];
  const outcome = neutralOutcome(game);
  if (outcome) lines.push(outcome);

  // The biggest swing by either side
  const reports = (["w", "b"] as const).map((c) =>
    buildGameReport(game, gameEval, c)
  );
  const worst = reports
    .map((r) => r.keyMoments[0])
    .filter((m) => !!m)
    .sort((a, b) => b.winLoss - a.winLoss)[0];
  let turningPly: number | undefined;
  if (worst && worst.winLoss >= 10) {
    turningPly = worst.idx;
    lines.push(
      `It turned with ${formatMoveLabel(worst)}.${
        worst.bestSan ? ` ${worst.bestSan} was the move there.` : ""
      }`
    );
  } else {
    lines.push(
      res === "1-0" || res === "0-1"
        ? "Nobody made one big mistake here. The winner got a little better move by move."
        : "Neither side made a big mistake."
    );
  }

  const brilliant = reports[0].moves.find(
    (m) => m.classification === MoveClassification.Splendid
  );
  if (brilliant)
    lines.push(`Wait until you see ${formatMoveLabel(brilliant)}. Brilliant!`);

  lines.push(
    "Did you play this game? Say which side you were, and I'll make the advice about you."
  );

  return {
    mood: "neutral",
    title: "Here's how the game went.",
    lines,
    turningPly,
  };
};
