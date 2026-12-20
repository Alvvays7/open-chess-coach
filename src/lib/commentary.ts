// Instant, free coach commentary for every move. Built only from the engine's
// evaluation and the board, so it needs no AI key and never invents tactics.
import { Chess, Move, PieceSymbol, Square } from "chess.js";
import { LineEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { getLineWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { uciMoveParams } from "@/lib/chess";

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
}

const PIECE_NAME: Record<PieceSymbol, string> = {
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

const playUci = (fen: string, uci?: string): Move | undefined => {
  if (!uci) return undefined;
  try {
    return new Chess(fen).move(uciMoveParams(uci));
  } catch {
    return undefined;
  }
};

// Pieces worth more than the attacker (or the king) that the piece on `square`
// attacks right after it moves: two or more is a fork.
const forkTargets = (fenAfter: string, square: Square): PieceSymbol[] => {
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
const moverMate = (line: LineEval | undefined, color: "w" | "b") => {
  if (!line?.mate) return undefined;
  return color === "w" ? line.mate : -line.mate;
};

// Same move → same phrase, but varied across the game so it doesn't feel canned.
const pick = (options: string[], seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return options[Math.abs(h) % options.length];
};

const list = (items: string[]) =>
  items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export const getCommentary = (m: CommentaryInput): Commentary | undefined => {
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
    } else if (played.isKingsideCastle() || played.isQueensideCastle()) {
      parts.push("Castling tucks the king away safely.");
    } else if (after.inCheck()) {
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
    : cls === MoveClassification.Blunder
      ? pick(
          ["Ouch, that's a blunder.", "Oh no, a blunder.", "That's a blunder."],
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
            ["A small inaccuracy.", "Slightly inaccurate.", "An inaccuracy."],
            seed
          );

  let why: string | undefined;

  if (mateAfter && mateAfter < 0) {
    why = `${winBefore < 15 ? "It was already lost, but this" : "This"} lets ${other} force checkmate${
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
    why =
      reply.to === played.to
        ? `The ${lost} on ${reply.to} can just be taken with ${reply.san}.`
        : `It leaves ${P} ${lost} on ${reply.to} hanging. ${Other} can play ${reply.san}.`;
  } else if (reply) {
    const replyFork = forkTargets(reply.after, reply.to as Square);
    if (replyFork.length >= 2) {
      why = `It allows ${reply.san}, forking the ${list(replyFork.map((p) => PIECE_NAME[p]))}.`;
    }
  }

  if (!why && bestMove) {
    const bestFork = forkTargets(bestMove.after, bestMove.to as Square);
    if (bestMove.captured && VALUE[bestMove.captured] >= 3) {
      why = `${S} could have won the ${PIECE_NAME[bestMove.captured]} with ${bestSan}.`;
    } else if (bestFork.length >= 2) {
      why = `${bestSan} was a fork of the ${list(bestFork.map((p) => PIECE_NAME[p]))}.`;
    }
  }

  if (!why) {
    if (winBefore > 65 && winAfter < 55) {
      why = `This lets the advantage slip. ${bestSan} kept it.`;
    } else if (winBefore > 40 && winAfter < 25) {
      why = `Now ${you ? `${opp} is` : "you are"} clearly better. ${bestSan} was the move.`;
    } else if (bestSan) {
      why =
        cls === MoveClassification.Inaccuracy
          ? `${bestSan} was more accurate.`
          : `${bestSan} was much better.`;
    }
  }

  const bigError =
    cls === MoveClassification.Mistake || cls === MoveClassification.Blunder;
  if (!you) {
    const text = [lead, why, bigError ? "Your chance: can you punish it?" : ""]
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
  return moverWin(best, color) - moverWin(line, color) <= 3;
};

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
  "missed-quiet": "Missed a quiet strong move",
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
