// Instant, free coach commentary for every move. Built only from the engine's
// evaluation and the board, so it needs no AI key and never invents tactics.
import { Chess, Move, PieceSymbol, Square } from "chess.js";
import { LineEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { getLineWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { getLineEvalLabel, uciMoveParams } from "@/lib/chess";

export type CoachMood =
  | "excited"
  | "happy"
  | "neutral"
  | "thinking"
  | "worried"
  | "shocked";

// Meme reactions, only for the game's big moments.
export type CoachMeme = "mindblown" | "cool" | "facepalm" | "headinhands";

export interface Commentary {
  mood: CoachMood;
  meme?: CoachMeme;
  text: string;
}

export interface CommentaryInput {
  fenBefore: string;
  uci: string;
  classification?: MoveClassification;
  linesBefore: LineEval[]; // engine lines before the move, best first
  lineAfter?: LineEval; // engine's main line after the move
  opening?: string;
  isStudent: boolean; // speak as "you" or by color
  // The game ended with this move in a draw by rule (third repetition or the
  // 50-move rule). The position alone doesn't show it.
  drawRule?: "repetition" | "fifty";
  // "advanced" (2000+): shorter, with the evaluation and the engine's line.
  level?: "club" | "advanced";
  // The same player's previous move, when it was a mistake or a blunder, as
  // "16... Nxc4": the move that may have caused the trouble here.
  earlierError?: string;
  // The coach is the opponent in this game, so he says "I" and "my", and
  // leaves out the grade and the engine's line (Play the coach).
  coachPlays?: boolean;
}

export const PIECE_NAME: Record<PieceSymbol, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export const MOOD_BY_CLASS: Record<MoveClassification, CoachMood> = {
  [MoveClassification.Splendid]: "excited",
  [MoveClassification.Perfect]: "excited",
  [MoveClassification.Best]: "happy",
  [MoveClassification.Excellent]: "happy",
  [MoveClassification.Opening]: "happy",
  [MoveClassification.Forced]: "neutral",
  [MoveClassification.Okay]: "neutral",
  [MoveClassification.Inaccuracy]: "thinking",
  [MoveClassification.Mistake]: "worried",
  [MoveClassification.Blunder]: "shocked",
};

export const ERROR_CLASSES = [
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];

export const playUci = (fen: string, uci?: string): Move | undefined => {
  if (!uci) return undefined;
  try {
    return new Chess(fen).move(uciMoveParams(uci));
  } catch {
    return undefined;
  }
};

// Pieces worth more than the attacker (or the king) that the piece on `square`
// attacks right after it moves: two or more is a fork.
export const forkTargets = (
  fenAfter: string,
  square: Square
): PieceSymbol[] => {
  try {
    const parts = fenAfter.split(" ");
    parts[1] = parts[1] === "w" ? "b" : "w"; // let the mover "move again"
    parts[3] = "-";
    const c = new Chess(parts.join(" "), { skipValidation: true });
    const attacker = c.get(square);
    if (!attacker) return [];
    const targets = c
      .moves({ square, verbose: true })
      .filter((m) => m.captured)
      .map((m) => m.captured as PieceSymbol);
    // the king can't be "captured" by chess.js, so check for it separately
    const kingSq = c
      .board()
      .flat()
      .find((p) => p && p.type === "k" && p.color !== attacker.color)?.square;
    if (kingSq && c.attackers(kingSq, attacker.color).includes(square)) {
      targets.push("k");
    }
    const worth = targets.filter(
      (t) => t === "k" || VALUE[t] > VALUE[attacker.type]
    );
    return Array.from(new Set(worth));
  } catch {
    return [];
  }
};

// Mover's point of view: positive = good for the side that just moved.
const moverWin = (line: LineEval | undefined, color: "w" | "b") => {
  if (!line) return 50;
  try {
    const w = getLineWinPercentage(line);
    return color === "w" ? w : 100 - w;
  } catch {
    return 50;
  }
};
export const moverMate = (line: LineEval | undefined, color: "w" | "b") => {
  if (!line?.mate) return undefined;
  return color === "w" ? line.mate : -line.mate;
};

// Same move → same phrase, but varied across the game so it doesn't feel canned.
// Material for `color` minus the other side's, in pawns (kings left out).
const materialOf = (fen: string, color: "w" | "b") => {
  let sum = 0;
  for (const row of new Chess(fen).board())
    for (const sq of row)
      if (sq && sq.type !== "k")
        sum += sq.color === color ? VALUE[sq.type] : -VALUE[sq.type];
  return sum;
};

// Plays an engine line from `fen` and returns what it does to `color`'s
// material once the captures are over: the line is cut after the last
// capture or check, at most `max` plies, so a trade half-done doesn't count.
const playLine = (
  fen: string,
  pv: string[] | undefined,
  color: "w" | "b",
  max = 8
): { sans: string[]; gain: number } | undefined => {
  if (!pv?.length) return undefined;
  const start = materialOf(fen, color);
  const game = new Chess(fen);
  const sans: string[] = [];
  let quiet = start;
  let quietAt = 0;
  for (const uci of pv.slice(0, max)) {
    let mv: Move;
    try {
      mv = game.move(uciMoveParams(uci));
    } catch {
      break;
    }
    sans.push(mv.san);
    if (mv.captured || mv.promotion || mv.san.includes("+")) continue;
    // a quiet move: the position is settled here
    quiet = materialOf(game.fen(), color);
    quietAt = sans.length;
  }
  if (!quietAt) return undefined; // the line never settled
  return { sans: sans.slice(0, quietAt), gain: quiet - start };
};

// Could the reply's capture already have been made before the move? Then the
// move didn't hang the piece: it just didn't save it.
const wasAlreadyHanging = (fenBefore: string, reply: Move): boolean => {
  const parts = fenBefore.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w"; // the other side to move
  parts[3] = "-";
  try {
    const g = new Chess(parts.join(" "));
    const mv = g.move({
      from: reply.from,
      to: reply.to,
      promotion: reply.promotion,
    });
    return mv.captured === reply.captured;
  } catch {
    return false;
  }
};

const materialName = (n: number) =>
  n >= 9
    ? "the queen"
    : n >= 7
      ? "a lot of material"
      : n >= 5
        ? "a rook"
        : n >= 3
          ? "a piece"
          : n === 2
            ? "two pawns"
            : "a pawn";

// A plain reason a better move existed, from playing the engine's lines out.
const reasonFromLines = (
  m: CommentaryInput,
  played: Move,
  best: LineEval | undefined,
  bestSan: string | undefined,
  S: string,
  you: boolean
): string | undefined => {
  const color = played.color;
  const bestLine = playLine(m.fenBefore, best?.pv, color);
  const playedLine = playLine(
    m.fenBefore,
    m.lineAfter?.pv ? [m.uci, ...m.lineAfter.pv] : undefined,
    color
  );
  if (!bestSan || !bestLine || !playedLine) return undefined;
  if (bestLine.gain - playedLine.gain < 1) return undefined;
  if (bestLine.gain >= 1 && playedLine.gain <= 0) {
    const won = materialName(bestLine.gain);
    return you
      ? `${bestSan} would have won ${won}.`
      : `${S} could have won ${won} with ${bestSan}.`;
  }
  if (playedLine.gain <= -1 && bestLine.gain >= playedLine.gain + 1) {
    const replies = playedLine.sans.slice(1, 5).join(" ");
    const loss = materialName(-playedLine.gain);
    if (m.coachPlays)
      return `That loses ${loss} in a few moves. ${bestSan} was safer.`;
    return you
      ? `This loses ${loss} after ${replies}. ${bestSan} was safer.`
      : `This loses ${S} ${loss} after ${replies}.`;
  }
  return undefined;
};

// Simple chess ideas when the engine's lines show no material reason.
const queensOff = (fen: string, pv: string[] | undefined, plies: number) => {
  const count = (g: Chess) =>
    g
      .board()
      .flat()
      .filter((sq) => sq?.type === "q").length;
  const game = new Chess(fen);
  const before = count(game);
  for (const uci of (pv ?? []).slice(0, plies)) {
    try {
      game.move(uciMoveParams(uci));
    } catch {
      break;
    }
  }
  return before >= 2 && before - count(game) >= 2;
};

const reasonFromIdeas = (
  fenBefore: string,
  played: Move,
  bestMove: Move | undefined,
  bestPv: string[] | undefined,
  afterPv: string[] | undefined,
  you: boolean
): string | undefined => {
  if (!bestMove) return undefined;
  const moveNo = Number(fenBefore.split(" ")[5]) || 1;
  const P = you ? "your" : played.color === "w" ? "White's" : "Black's";
  // Trading queens while your king is still in the middle.
  const homeKing = played.color === "w" ? "e1" : "e8";
  const kingHome = new Chess(fenBefore).get(homeKing as Square);
  if (
    kingHome?.type === "k" &&
    kingHome.color === played.color &&
    queensOff(fenBefore, bestPv, 3) &&
    !queensOff(fenBefore, [played.lan, ...(afterPv ?? [])], 3)
  )
    return `${bestMove.san} trades queens and takes the heat off ${P} king.`;
  if (bestMove.isKingsideCastle() || bestMove.isQueensideCastle())
    return `Castling with ${bestMove.san} would have tucked ${P} king away.`;
  if (
    played.piece === "k" &&
    !played.isKingsideCastle() &&
    !played.isQueensideCastle() &&
    moveNo <= 20 &&
    new Chess(fenBefore).getCastlingRights(played.color).k
  )
    return `Moving the king gives up castling. ${bestMove.san} was better.`;
  const backRank = played.color === "w" ? "1" : "8";
  if (
    moveNo <= 12 &&
    (bestMove.piece === "n" || bestMove.piece === "b") &&
    bestMove.from.endsWith(backRank) &&
    !(
      (played.piece === "n" || played.piece === "b") &&
      played.from.endsWith(backRank)
    )
  )
    return `${bestMove.san} develops a piece, which matters more in the opening.`;
  return undefined;
};

const pick = (options: string[], seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return options[Math.abs(h) % options.length];
};

const list = (items: string[]) =>
  items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

// The engine's line in notation, with move numbers: "12. Nf3 Nc6 13. d4".
export const formatLine = (fen: string, pv: string[], n = 4): string => {
  const g = new Chess(fen);
  const parts: string[] = [];
  for (const uci of pv.slice(0, n)) {
    const num = g.moveNumber();
    const white = g.turn() === "w";
    let san: string;
    try {
      san = g.move(uciMoveParams(uci)).san;
    } catch {
      break;
    }
    parts.push(
      white ? `${num}. ${san}` : parts.length ? san : `${num}... ${san}`
    );
  }
  return parts.join(" ");
};

export const getCommentary = (m: CommentaryInput): Commentary | undefined => {
  const c = baseCommentary(m);
  if (!c || m.level !== "advanced") return c;
  // For a strong player: no jokes, and on an error the numbers and the line.
  const best = m.linesBefore[0];
  const isError =
    !!m.classification && ERROR_CLASSES.includes(m.classification);
  if (!isError || !best || !m.lineAfter || !m.lineAfter.pv.length)
    return { mood: c.mood, text: c.text };
  const line = formatLine(m.fenBefore, best.pv);
  return {
    mood: c.mood,
    text: `${c.text} Eval ${getLineEvalLabel(best)} → ${getLineEvalLabel(m.lineAfter)}.${
      line ? ` Best line: ${line}.` : ""
    }`,
  };
};

const baseCommentary = (m: CommentaryInput): Commentary | undefined => {
  const adv = m.level === "advanced";
  const played = playUci(m.fenBefore, m.uci);
  if (!played) return undefined;

  const color = played.color;
  const you = m.isStudent;
  const S = you ? "You" : color === "w" ? "White" : "Black"; // subject
  const P = you ? "your" : color === "w" ? "White's" : "Black's"; // possessive
  const opp = color === "w" ? "Black" : "White";
  // The other side, as a sentence subject: the student is "you".
  const other = you ? opp : "you";
  const Other = you ? opp : "You";
  const coachPlays = you && !!m.coachPlays;
  const seed = m.fenBefore + m.uci;
  const cls = m.classification;
  // The coach is on the student's side: an opponent's blunder is good news.
  const mood: CoachMood = !cls
    ? "neutral"
    : you
      ? MOOD_BY_CLASS[cls]
      : cls === MoveClassification.Blunder || cls === MoveClassification.Mistake
        ? "happy"
        : cls === MoveClassification.Splendid
          ? "shocked"
          : cls === MoveClassification.Perfect
            ? "thinking"
            : "neutral";

  const after = new Chess(played.after);
  if (after.isCheckmate() && !you) {
    return {
      mood: "worried",
      text: `Checkmate. ${S} wins this one. Let's see where it went wrong.`,
    };
  }
  if (after.isCheckmate()) {
    return {
      mood: "excited",
      meme: "cool",
      text: pick(
        [
          "Checkmate! What a finish.",
          "Checkmate! Game over.",
          "And that's checkmate!",
        ],
        seed
      ),
    };
  }

  if (cls === MoveClassification.Opening) {
    return {
      mood,
      text: m.opening
        ? `Standard theory. This is the ${m.opening}.`
        : pick(
            [
              "A solid book move.",
              "Standard opening theory.",
              "A known opening move.",
            ],
            seed
          ),
    };
  }
  if (cls === MoveClassification.Forced) {
    return { mood, text: "The only legal move here." };
  }

  const best = m.linesBefore[0];
  const bestMove = playUci(m.fenBefore, best?.pv[0]);
  const playedBest = best?.pv[0] === m.uci;
  const bestSan = bestMove?.san;

  const mateAfter = moverMate(m.lineAfter, color);
  const mateBefore = moverMate(best, color);
  const winBefore = moverWin(best, color);
  const winAfter = moverWin(m.lineAfter, color);

  const fork = forkTargets(played.after, played.to as Square);
  const reply = playUci(played.after, m.lineAfter?.pv[0]);

  // --- the game ends in a draw ------------------------------------------------
  if (after.isStalemate()) {
    const noMoves = coachPlays
      ? "Stalemate! I have no legal moves and I'm not in check, so the game is a draw."
      : `Stalemate! ${Other} ${you ? "has" : "have"} no legal moves and ${you ? "isn't" : "aren't"} in check, so the game is a draw.`;
    if (winBefore >= 65) {
      return {
        mood: you ? "worried" : "happy",
        text: `${noMoves} ${you ? "You were" : `${S} was`} winning here${
          bestSan ? `: ${bestSan} would have kept the win` : ""
        }${mateBefore && mateBefore > 0 ? `, with checkmate in ${mateBefore}` : ""}.`,
      };
    }
    if (winBefore <= 35) {
      return {
        mood: you ? "excited" : "worried",
        text: `${noMoves} ${you ? "A great save from a lost position." : `${S} escapes with a draw.`}`,
      };
    }
    return { mood: "neutral", text: noMoves };
  }
  if (m.drawRule) {
    const why =
      m.drawRule === "repetition"
        ? "That's the same position for the third time, so the game is a draw by repetition."
        : "Fifty moves in a row without a capture or a pawn move, so the game is a draw.";
    if (winBefore >= 65) {
      return {
        mood: you ? "worried" : "happy",
        text: `${why} ${you ? "You were" : `${S} was`} better here${
          bestSan ? `: ${bestSan} would have kept playing for the win` : ""
        }.`,
      };
    }
    if (winBefore <= 35) {
      return {
        mood: you ? "excited" : "worried",
        text: `${why} ${you ? "A good escape from a worse position." : `${S} escapes with a draw.`}`,
      };
    }
    return { mood: "neutral", text: why };
  }
  if (after.isInsufficientMaterial()) {
    return {
      mood: "neutral",
      text: "Neither side has enough pieces left to checkmate, so the game is a draw.",
    };
  }

  // --- good moves -----------------------------------------------------------
  if (!cls || !ERROR_CLASSES.includes(cls)) {
    const parts: string[] = [];
    if (cls === MoveClassification.Splendid) {
      parts.push(
        you
          ? pick(["Brilliant!", "Wow, brilliant!", "A brilliant idea!"], seed)
          : `A brilliant move by ${S}!`
      );
      parts.push(
        played.captured && VALUE[played.captured] >= VALUE[played.piece]
          ? "It looks risky, but it works."
          : `${S === "You" ? "You give" : `${S} gives`} up material, and it pays off.`
      );
    } else if (cls === MoveClassification.Perfect) {
      parts.push(
        you
          ? pick(
              [
                "You found it! Every other move gives something away.",
                "Great find. Nothing else works here.",
              ],
              seed
            )
          : `${S} found the only good move here.`
      );
    } else if (cls === MoveClassification.Best) {
      parts.push(
        you
          ? pick(
              ["Spot on.", "Exactly right.", "That's what I'd play too."],
              seed
            )
          : pick(
              [
                `${S} finds the best move.`,
                `A strong reply by ${S}.`,
                `${S} plays it well.`,
              ],
              seed
            )
      );
    } else if (cls === MoveClassification.Excellent) {
      parts.push(
        you
          ? pick(["Very strong.", "Nicely played.", "Great choice."], seed)
          : pick([`A good move by ${S}.`, `Solid play by ${S}.`], seed)
      );
    } else if (cls === MoveClassification.Okay) {
      parts.push(
        bestSan && !playedBest
          ? `A fine move${you ? "" : ` by ${S}`}, though ${bestSan} was a bit better.`
          : `A fine move${you ? "" : ` by ${S}`}.`
      );
    }

    if (mateAfter && mateAfter > 0) {
      parts.push(
        mateAfter === 1
          ? "Checkmate is coming next move."
          : `There's a forced checkmate in ${mateAfter} now.`
      );
    } else if (fork.length >= 2) {
      parts.push(`It forks the ${list(fork.map((p) => PIECE_NAME[p]))}.`);
    } else if (
      played.captured &&
      VALUE[played.captured] >= 3 &&
      cls !== MoveClassification.Okay
    ) {
      parts.push(
        reply?.to === played.to
          ? `Trading on ${played.to} is the right call.`
          : `Taking the ${PIECE_NAME[played.captured]} on ${played.to} is right.`
      );
    } else if (
      !adv &&
      (played.isKingsideCastle() || played.isQueensideCastle())
    ) {
      parts.push("Castling tucks the king away safely.");
    } else if (!adv && after.inCheck() && winAfter >= 60) {
      // Only when there's pressure to keep: not in a level position.
      parts.push("Check, and it keeps the pressure on.");
    }
    return {
      mood,
      meme:
        you && cls === MoveClassification.Splendid ? "mindblown" : undefined,
      text: parts.join(" "),
    };
  }

  // --- errors ---------------------------------------------------------------
  const lead = !you
    ? cls === MoveClassification.Blunder
      ? pick([`${S} blundered!`, `A blunder by ${S}!`], seed)
      : cls === MoveClassification.Mistake
        ? pick([`${S} made a mistake.`, `A mistake by ${S}.`], seed)
        : `A small inaccuracy by ${S}.`
    : coachPlays
      ? cls === MoveClassification.Blunder
        ? pick(["Ouch.", "Oh no.", "Oops."], seed)
        : cls === MoveClassification.Mistake
          ? pick(["Hmm.", "Not quite."], seed)
          : ""
      : adv
        ? cls === MoveClassification.Blunder
          ? "A blunder."
          : cls === MoveClassification.Mistake
            ? "A mistake."
            : "An inaccuracy."
        : cls === MoveClassification.Blunder
          ? pick(
              [
                "Ouch, that's a blunder.",
                "Oh no, a blunder.",
                "That's a blunder.",
              ],
              seed
            )
          : cls === MoveClassification.Mistake
            ? pick(
                [
                  "That's a mistake.",
                  "Hmm, a mistake.",
                  "Not the best, that's a mistake.",
                ],
                seed
              )
            : pick(
                [
                  "A small inaccuracy.",
                  "Slightly inaccurate.",
                  "An inaccuracy.",
                ],
                seed
              );

  let why: string | undefined;

  if (mateAfter && mateAfter < 0) {
    why = `${winBefore < 15 ? "It was already lost, but this" : "This"} lets ${coachPlays ? "me" : other} force checkmate${
      Math.abs(mateAfter) > 1 ? ` in ${Math.abs(mateAfter)}` : ""
    }.`;
  } else if (mateBefore && mateBefore > 0 && !(mateAfter && mateAfter > 0)) {
    why = `${S} missed a checkmate in ${mateBefore}, starting with ${bestSan}.`;
  } else if (
    reply?.captured &&
    VALUE[reply.captured] >= 3 &&
    // a recapture after an even trade isn't a hanging piece
    !(played.captured && VALUE[played.captured] >= VALUE[reply.captured])
  ) {
    const lost = PIECE_NAME[reply.captured];
    const already =
      reply.to !== played.to && wasAlreadyHanging(m.fenBefore, reply);
    // Even the engine's best move loses material: there was no full rescue,
    // so this move only made a bad situation a little worse.
    const bestGain = already
      ? playLine(m.fenBefore, best?.pv, color)?.gain
      : undefined;
    const noRescue =
      bestGain !== undefined &&
      bestGain < 0 &&
      -bestGain < VALUE[reply.captured] &&
      !!bestSan &&
      !playedBest;
    const taker = `my ${PIECE_NAME[reply.piece]}`;
    why =
      coachPlays && reply.to === played.to
        ? `I can just take your ${lost} with ${taker}.`
        : reply.to === played.to
          ? `The ${lost} on ${reply.to} can just be taken with ${reply.san}.`
          : coachPlays
            ? already
              ? `Your ${lost} on ${reply.to} is still in danger. I can take it with ${taker}.`
              : `That leaves your ${lost} on ${reply.to} open. I can take it with ${taker}.`
            : already
              ? `It doesn't save ${P} ${lost} on ${reply.to}, which is still hanging: ${other} can play ${reply.san}.${
                  noRescue
                    ? ` There was no way to save everything here: even ${bestSan} loses ${materialName(-bestGain)}, but less than this.${
                        m.earlierError
                          ? ` The real mistake came a move earlier, with ${m.earlierError}.`
                          : ""
                      }`
                    : ""
                }`
              : `It leaves ${P} ${lost} on ${reply.to} hanging. ${Other} can play ${reply.san}.`;
  } else if (reply) {
    const replyFork = forkTargets(reply.after, reply.to as Square);
    if (replyFork.length >= 2) {
      why = `It allows ${reply.san}, forking the ${list(replyFork.map((p) => PIECE_NAME[p]))}.`;
    }
  }

  if (!why && bestMove) {
    const bestFork = forkTargets(bestMove.after, bestMove.to as Square);
    // Only "won" if the line really ends up ahead: Nxd4 exd4 is just a trade.
    const bestGain = playLine(m.fenBefore, best?.pv, color)?.gain ?? 0;
    if (
      bestMove.captured &&
      VALUE[bestMove.captured] >= 3 &&
      bestGain >= VALUE[bestMove.captured]
    ) {
      why = `${S} could have won the ${PIECE_NAME[bestMove.captured]} with ${bestSan}.`;
    } else if (bestFork.length >= 2) {
      why = `${bestSan} was a fork of the ${list(bestFork.map((p) => PIECE_NAME[p]))}.`;
    }
  }

  if (!why) why = reasonFromLines(m, played, best, bestSan, S, you);
  if (!why)
    why = reasonFromIdeas(
      m.fenBefore,
      played,
      bestMove,
      best?.pv,
      m.lineAfter?.pv,
      you
    );

  if (!why) {
    if (winBefore > 65 && winAfter < 55) {
      why = `This lets the advantage slip. ${bestSan} would have kept it.`;
    } else if (winBefore > 40 && winAfter < 25) {
      why = `Now ${coachPlays ? "I'm" : you ? `${opp} is` : "you are"} clearly better. ${bestSan} was the move.`;
    } else if (bestSan) {
      why =
        cls === MoveClassification.Inaccuracy
          ? coachPlays
            ? [
                `I'd have liked ${bestSan} more.`,
                `${bestSan} was a bit better.`,
                `Not bad, but ${bestSan} was stronger.`,
              ][Number(m.fenBefore.split(" ")[5]) % 3]
            : `${bestSan} was more accurate.`
          : `${bestSan} was much better.`;
    }
  }

  const bigError =
    cls === MoveClassification.Mistake || cls === MoveClassification.Blunder;
  if (!you) {
    // Nothing to punish once the game is over (no reply line).
    const canPunish = bigError && !!m.lineAfter?.pv.length;
    const text = [lead, why, canPunish ? "Your chance: can you punish it?" : ""]
      .filter(Boolean)
      .join(" ");
    return { mood, text };
  }
  const missedWin =
    (!!mateBefore && mateBefore > 0 && !(mateAfter && mateAfter > 0)) ||
    (winBefore >= 70 && winAfter <= 50);
  const meme: CoachMeme | undefined =
    bigError && missedWin
      ? "headinhands"
      : cls === MoveClassification.Blunder
        ? "facepalm"
        : undefined;

  return { mood, meme, text: [lead, why].filter(Boolean).join(" ") };
};

// Is `uci` a good enough answer to a retry? It must be among the engine's top
// lines and close to the best one.
export const isGoodRetry = (
  uci: string,
  lines: LineEval[],
  color: "w" | "b"
): boolean => {
  const best = lines[0];
  if (!best) return false;
  if (best.pv[0] === uci) return true;
  const line = lines.find((l) => l.pv[0] === uci);
  if (!line) return false;
  return keepsAlmostAll(best, line, color);
};

// A move the engine didn't list can still be just as good: judge it on the
// position after it (afterLine, the best line from there) against the best
// line before. Both must come from the same engine at the same depth.
export const keepsAlmostAll = (
  best: LineEval | undefined,
  afterLine: LineEval | undefined,
  color: "w" | "b"
): boolean =>
  !!best &&
  !!afterLine &&
  moverWin(best, color) - moverWin(afterLine, color) <= 3;

// ---- mistake tags --------------------------------------------------------------
// What kind of slip a move was, from the same engine facts the coach talks
// about. The roadmap uses these to show each skill's examples from your games.

export type MistakeTag =
  | "allowed-mate"
  | "missed-mate"
  | "hung-piece"
  | "allowed-fork"
  | "missed-material"
  | "missed-fork"
  | "threw-advantage"
  | "missed-quiet";

export const TAG_NAMES: Record<MistakeTag, string> = {
  "allowed-mate": "Allowed a checkmate",
  "missed-mate": "Missed a checkmate",
  "hung-piece": "Left a piece hanging",
  "allowed-fork": "Walked into a fork",
  "missed-material": "Missed winning material",
  "missed-fork": "Missed a fork",
  "threw-advantage": "Let a winning position slip",
  "missed-quiet": "Missed a strong quiet move",
};

export const getMistakeTags = (m: {
  fenBefore: string;
  uci: string;
  linesBefore: LineEval[];
  lineAfter?: LineEval;
}): MistakeTag[] => {
  const played = playUci(m.fenBefore, m.uci);
  if (!played) return [];
  const color = played.color;
  const best = m.linesBefore[0];
  const bestMove = playUci(m.fenBefore, best?.pv[0]);
  const reply = playUci(played.after, m.lineAfter?.pv[0]);
  const mateAfter = moverMate(m.lineAfter, color);
  const mateBefore = moverMate(best, color);
  const tags: MistakeTag[] = [];

  if (mateAfter && mateAfter < 0) tags.push("allowed-mate");
  if (mateBefore && mateBefore > 0 && !(mateAfter && mateAfter > 0))
    tags.push("missed-mate");
  if (
    reply?.captured &&
    VALUE[reply.captured] >= 3 &&
    !(played.captured && VALUE[played.captured] >= VALUE[reply.captured])
  )
    tags.push("hung-piece");
  if (reply && forkTargets(reply.after, reply.to as Square).length >= 2)
    tags.push("allowed-fork");
  if (bestMove?.captured && VALUE[bestMove.captured] >= 3)
    tags.push("missed-material");
  if (
    bestMove &&
    forkTargets(bestMove.after, bestMove.to as Square).length >= 2
  )
    tags.push("missed-fork");
  if (moverWin(best, color) > 65 && moverWin(m.lineAfter, color) < 55)
    tags.push("threw-advantage");
  if (
    !tags.length &&
    bestMove &&
    !bestMove.captured &&
    !new Chess(bestMove.after).inCheck()
  )
    tags.push("missed-quiet");
  return tags;
};

// How many of the opponent's moves it took to punish a mistake: 1 when the
// very next move wins material or mates (a threat seen one move ahead), 2 or
// more when it took a forcing sequence (seeing it needed calculation). 0
// when the line wins no material and doesn't mate: a positional mistake.
export const punishDepth = (m: {
  fenBefore: string;
  uci: string;
  lineAfter?: LineEval;
}): number => {
  const played = playUci(m.fenBefore, m.uci);
  if (!played || !m.lineAfter) return 0;
  const color = played.color;
  const mate = moverMate(m.lineAfter, color);
  if (mate !== undefined && mate < 0) return -mate;

  const start = materialOf(played.after, color);
  const game = new Chess(played.after);
  const nets: number[] = [];
  let settled = -1;
  for (const uci of m.lineAfter.pv.slice(0, 10)) {
    let mv: Move;
    try {
      mv = game.move(uciMoveParams(uci));
    } catch {
      break;
    }
    nets.push(materialOf(game.fen(), color) - start);
    // a quiet move: the captures are over here
    if (!mv.captured && !mv.promotion && !mv.san.includes("+"))
      settled = nets.length - 1;
  }
  if (settled < 0 || nets[settled] > -2) return 0;
  // The first ply from which the loss stays: a trade on the way doesn't count.
  let from = settled;
  while (from > 0 && nets[from - 1] <= -2) from--;
  return Math.floor(from / 2) + 1;
};
