// Instant, free coach commentary for every move. Built only from the engine's
// evaluation and the board, so it needs no AI key and never invents tactics.
import { Chess, Move, Square } from "chess.js";
import { LineEval, PositionEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { getLineWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { getLineEvalLabel, uciMoveParams } from "@/lib/chess";
import {
  atRisk,
  cap,
  castles,
  forkTargets,
  materialOf,
  moveNumber,
  newlyAttacked,
  PIECE_NAME,
  playUci,
  safeFork,
  toDo,
  VALUE,
} from "@/lib/boardFacts";
import {
  GameNotes,
  newNotes,
  NOD,
  point,
  allowed,
  Say,
  sayer,
  whatItDid,
} from "@/lib/reviewVoice";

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
  newOpening?: string; // the opening's name, when this move is the first in it
  isStudent: boolean; // speak as "you" or by color
  // The game ended with this move in a draw by rule (third repetition or the
  // 50-move rule). The position alone doesn't show it.
  drawRule?: "repetition" | "fifty";
  // "advanced" (2000+): with the evaluation and the engine's line.
  level?: "club" | "advanced";
  // The same player's previous move, when it was a mistake or a blunder, as
  // "16... Nxc4": the move that may have caused the trouble here.
  earlierError?: string;
  // The coach is the opponent in this game, so he says "I" and "my", and
  // leaves out the grade and the engine's line (Play the coach).
  coachPlays?: boolean;
  previous?: Move; // the move before this one, when there are no notes
  moves?: Move[]; // the game so far, when there are no notes
  notes?: GameNotes; // what happened and was said earlier in this game
}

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
export const moverMate = (
  line: Pick<LineEval, "mate"> | undefined,
  color: "w" | "b"
) => {
  if (!line?.mate) return undefined;
  return color === "w" ? line.mate : -line.mate;
};

// Plays an engine line from `fen` and returns what it does to `color`'s
// material once the captures are over: the line is cut after the last
// capture or check, at most `max` plies, so a trade half-done doesn't count.
const playLine = (
  fen: string,
  pv: string[] | undefined,
  color: "w" | "b",
  max = 8
): { moves: Move[]; gain: number } | undefined => {
  if (!pv?.length) return undefined;
  const start = materialOf(fen, color);
  const game = new Chess(fen);
  const moves: Move[] = [];
  let quiet = start;
  let quietAt = 0;
  for (const uci of pv.slice(0, max)) {
    let mv: Move;
    try {
      mv = game.move(uciMoveParams(uci));
    } catch {
      break;
    }
    moves.push(mv);
    if (mv.captured || mv.promotion || mv.san.includes("+")) continue;
    // a quiet move: the position is settled here
    quiet = materialOf(game.fen(), color);
    quietAt = moves.length;
  }
  if (!quietAt) return undefined; // the line never settled
  return { moves: moves.slice(0, quietAt), gain: quiet - start };
};

// Was the piece already there to be won before the move? Then the move didn't
// hang it: it just didn't save it.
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
    return (
      mv.captured === reply.captured &&
      atRisk(new Chess(fenBefore), reply.to) > 0
    );
  } catch {
    return false;
  }
};

// What a line wins, by the pieces themselves: "m" is a bishop or a knight, and
// what was given for it comes after the dash.
const WON: Record<string, string> = {
  "p-": "a pawn",
  "pp-": "two pawns",
  "ppp-": "three pawns",
  "m-": "a piece",
  "mp-": "a piece and a pawn",
  "m-p": "a piece for a pawn",
  "m-pp": "a piece for two pawns",
  "mm-": "two pieces",
  "mm-r": "two pieces for a rook",
  "r-": "a rook",
  "pr-": "a rook and a pawn",
  "r-m": "a rook for a smaller piece",
  "q-": "the queen",
  "q-m": "the queen for a piece",
  "q-r": "the queen for a rook",
};

const materialName = (moves: Move[], winner: "w" | "b"): string => {
  const kind = (p: string) => (p === "n" || p === "b" ? "m" : p);
  const won: string[] = [];
  const given: string[] = [];
  let n = 0;
  for (const mv of moves) {
    const sign = mv.color === winner ? 1 : -1;
    if (mv.promotion) n += sign * (VALUE[mv.promotion] - VALUE.p);
    if (!mv.captured) continue;
    n += sign * VALUE[mv.captured];
    // like for like is a trade: it cancels out
    const [mine, theirs] = sign > 0 ? [won, given] : [given, won];
    const same = theirs.indexOf(kind(mv.captured));
    if (same >= 0) theirs.splice(same, 1);
    else mine.push(kind(mv.captured));
  }
  const name = moves.some((mv) => mv.promotion)
    ? undefined
    : WON[`${won.sort().join("")}-${given.sort().join("")}`];
  return name ?? (n >= 5 ? "a lot of material" : "some material");
};

// A plain reason a better move existed, from playing the engine's lines out.
const reasonFromLines = (
  m: CommentaryInput,
  played: Move,
  better: Move | undefined,
  S: string,
  P: string,
  O: string,
  say: Say
): string | undefined => {
  const you = m.isStudent;
  const color = played.color;
  const bestLine = playLine(m.fenBefore, m.linesBefore[0]?.pv, color);
  const playedLine = playLine(
    m.fenBefore,
    m.lineAfter?.pv ? [m.uci, ...m.lineAfter.pv] : undefined,
    color
  );
  if (!better || !bestLine || !playedLine) return undefined;
  if (bestLine.gain - playedLine.gain < 1) return undefined;
  if (bestLine.gain >= 1 && playedLine.gain <= 0) {
    const won = materialName(bestLine.moves, color);
    return you
      ? say([
          `You could have won ${won} here. The first step: ${toDo(better)}.`,
          `It was better to ${toDo(better)}. That wins ${won}.`,
        ])
      : say([
          `${S} could have won ${won} here.`,
          `${S} missed ${won} there.`,
          `${S} could have had ${won} there. Lucky you.`,
        ]);
  }
  if (playedLine.gain <= -1) {
    const loss = materialName(playedLine.moves, color === "w" ? "b" : "w");
    if (m.coachPlays)
      return `That loses ${loss} in a few moves. It was safer to ${toDo(better)}.`;
    // One capture and nothing back: he can point at what falls.
    const captures = playedLine.moves.filter((mv) => mv.captured);
    const falls = captures.length === 1 ? captures[0] : undefined;
    const there = falls && new Chess(played.after).get(falls.to);
    if (
      falls &&
      there &&
      there.type === falls.captured &&
      there.color === color &&
      !playedLine.moves
        .slice(1, playedLine.moves.indexOf(falls))
        .some((mv) => mv.from === falls.to || mv.to === falls.to)
    ) {
      const what = `${P} ${PIECE_NAME[there.type]} on ${falls.to}`;
      const lost =
        playedLine.moves[1] === falls
          ? `${cap(O)} can take ${what} now.`
          : `${cap(what)} is going to fall in a few moves.`;
      return you ? `${lost} It was safer to ${toDo(better)}.` : lost;
    }
    return you
      ? `This ends up costing you ${loss}. It was safer to ${toDo(better)}.`
      : say([
          `This ends up costing ${S} ${loss}.`,
          `${S} is going to lose ${loss} over this.`,
          `That's not free: ${S} loses ${loss} in the end.`,
        ]);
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
  m: CommentaryInput,
  played: Move,
  better: Move,
  P: string,
  say: Say
): string | undefined => {
  const { color } = played;
  const before = new Chess(m.fenBefore);
  const moveNo = Number(m.fenBefore.split(" ")[5]) || 1;
  // Trading queens while your king is still in the middle.
  const home = before.get(color === "w" ? "e1" : "e8");
  const kingHome = home?.type === "k" && home.color === color;
  if (
    kingHome &&
    queensOff(m.fenBefore, m.linesBefore[0]?.pv, 3) &&
    !queensOff(m.fenBefore, [played.lan, ...(m.lineAfter?.pv ?? [])], 3)
  )
    return say(
      [
        `Trading queens was a good idea here, with ${P} king still in the middle.`,
      ],
      1
    );
  if (castles(better))
    return say(
      [
        `It was time to castle: ${P} king is still in the middle.`,
        `Castling was still the thing to do. ${cap(P)} king needs a home.`,
        `${cap(P)} king would like to castle first.`,
      ],
      1
    );
  if (
    played.piece === "k" &&
    !castles(played) &&
    moveNo <= 20 &&
    before.getCastlingRights(color).k
  )
    return `Now ${P} king can't castle anymore. It was better to ${toDo(better)}.`;
  const backRank = color === "w" ? "1" : "8";
  const fromHome = (mv: Move) =>
    "nb".includes(mv.piece) && mv.from.endsWith(backRank);
  if (moveNo <= 12 && fromHome(better) && !fromHome(played))
    return say(
      [
        `${cap(P)} ${PIECE_NAME[better.piece]} on ${better.from} is still at home. It could have come to ${better.to}.`,
        `First get everyone into the game: the ${PIECE_NAME[better.piece]} on ${better.from} could go to ${better.to}.`,
      ],
      1
    );
  return undefined;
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
  const played = playUci(m.fenBefore, m.uci);
  if (!played) return undefined;

  const color = played.color;
  const you = m.isStudent;
  const coachPlays = you && !!m.coachPlays;
  const Mover = color === "w" ? "White" : "Black";
  const Rival = color === "w" ? "Black" : "White";
  const S = you ? "You" : Mover; // the side that moved
  const P = you ? "your" : `${Mover}'s`;
  const O = coachPlays ? "I" : you ? Rival : "you"; // the other side
  const cls = m.classification;
  const notes = m.notes ?? newNotes();
  const ply =
    notes.moves.length ||
    Number(m.fenBefore.split(" ")[5]) * 2 - (color === "w" ? 1 : 0);
  const say = sayer(notes, ply);
  const explain = sayer(notes, ply, true); // for what can't be left out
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

  const best = m.linesBefore[0];
  const bestMove = playUci(m.fenBefore, best?.pv[0]);
  const mateAfter = moverMate(m.lineAfter, color);
  const mateBefore = moverMate(best, color);
  const winBefore = moverWin(best, color);
  const winAfter = moverWin(m.lineAfter, color);
  const forStudent = (win: number) => (you ? win : 100 - win);
  const lowest = notes.lowest;
  if (best) notes.lowest = Math.min(lowest, forStudent(winBefore));

  // --- the game ends ----------------------------------------------------------
  const after = new Chess(played.after);
  if (after.isCheckmate())
    return you
      ? {
          mood: "excited",
          meme: "cool",
          text:
            lowest <= 20
              ? "Checkmate! And you were losing earlier. What a comeback."
              : `Checkmate! Your ${PIECE_NAME[played.piece]} finishes it.`,
        }
      : {
          mood: "worried",
          text: "That's checkmate. It happens to all of us. Let's go back and find where it turned.",
        };

  const drawn = after.isStalemate()
    ? coachPlays
      ? "Stalemate! I have no legal moves and I'm not in check, so the game is a draw."
      : `Stalemate! ${cap(O)} ${you ? "has" : "have"} no legal moves and ${you ? "isn't" : "aren't"} in check, so the game is a draw.`
    : m.drawRule === "repetition"
      ? "That's the same position for the third time, so the game is a draw by repetition."
      : m.drawRule === "fifty"
        ? "Fifty moves in a row without a capture or a pawn move, so the game is a draw."
        : undefined;
  if (drawn) {
    if (winBefore >= 65)
      return {
        mood: you ? "worried" : "happy",
        text: `${drawn} ${you ? "You were" : `${S} was`} ${after.isStalemate() ? "winning" : "better"} here.${
          bestMove
            ? ` The way to keep ${mateBefore && mateBefore > 0 ? `the checkmate in ${mateBefore}` : "it that way"} was to ${toDo(bestMove)}.`
            : ""
        }`,
      };
    if (winBefore <= 35)
      return {
        mood: you ? "excited" : "worried",
        text: `${drawn} ${you ? "You were losing, so that's a great save." : `${S} was losing, and gets away with it.`}`,
      };
    return { mood: "neutral", text: drawn };
  }
  if (after.isInsufficientMaterial())
    return {
      mood: "neutral",
      text: "Neither side has enough pieces left to checkmate, so the game is a draw.",
    };

  const reply = playUci(played.after, m.lineAfter?.pv[0]);
  const next = reply && playUci(reply.after, m.lineAfter?.pv[1]);

  // --- good moves -------------------------------------------------------------
  if (!cls || !ERROR_CLASSES.includes(cls)) {
    const splendid = cls === MoveClassification.Splendid;
    const facts = {
      move: played,
      yours: you,
      reply,
      next,
      gain:
        playLine(m.fenBefore, [m.uci, ...(m.lineAfter?.pv ?? [])], color)
          ?.gain ?? 0,
      mateIn: mateAfter && mateAfter > 0 ? mateAfter : undefined,
      nearlyOver: !!mateAfter && Math.abs(mateAfter) <= 3,
      win: forStudent(winAfter),
      opening: m.newOpening,
    };
    const parts: (string | undefined)[] = [];
    if (splendid) {
      notes.offered = { ply, square: played.to };
      const given =
        reply?.captured && VALUE[reply.captured] >= 3
          ? `the ${PIECE_NAME[reply.captured]}`
          : "material";
      parts.push(
        you
          ? say([
              `Wow. You offer ${given}, and it works!`,
              `You let ${given} go on purpose. That takes courage, and it's right.`,
            ])
          : say([`Ouch, that's clever. ${S} offers ${given}, and it works.`])
      );
    }
    if (
      you &&
      mateBefore === 1 &&
      bestMove &&
      facts.win >= 90 &&
      !played.san.includes("#")
    )
      parts.push(
        say(
          [
            `There was a checkmate right here: ${toDo(bestMove)}. No harm done, you're still winning.`,
          ],
          1
        )
      );
    if (!parts.some(Boolean) || (splendid && !played.captured))
      parts.push(whatItDid(facts, notes, say));
    if (cls === MoveClassification.Perfect)
      parts.push(
        you
          ? say(
              [
                "Good that you saw it: everything else gave something away.",
                "Any other move would have cost you.",
                "Not easy to find, and you needed it.",
              ],
              1
            )
          : say([`${S} really had to find that.`], 1)
      );
    if (cls === MoveClassification.Forced && !parts.some(Boolean))
      parts.push(
        say([`${S} had no other legal move.`], 1) ?? say(["No choice there."])
      );
    if (
      cls === MoveClassification.Okay &&
      bestMove &&
      best.pv[0] !== m.uci &&
      !parts.some(Boolean)
    )
      parts.push(
        you
          ? say(
              [
                `That works. I was thinking you'd ${toDo(bestMove)}.`,
                `Fine by me, though I'd maybe ${toDo(bestMove)}.`,
                `You could also ${toDo(bestMove)}, but this is okay.`,
              ],
              1
            )
          : undefined
      );
    // Nothing to tell: a word now and then, and otherwise he lets you play.
    if (!parts.some(Boolean) && ply - (notes.nodded ?? -99) >= 12) {
      parts.push(say(NOD[you ? "yours" : "theirs"], 3));
      notes.nodded = ply;
    }
    return {
      mood,
      meme: you && splendid ? "mindblown" : undefined,
      text: parts.filter(Boolean).join(" "),
    };
  }

  // --- errors -----------------------------------------------------------------
  const bigError =
    cls === MoveClassification.Mistake || cls === MoveClassification.Blunder;
  // Nothing to use once the game is over (no reply line).
  const yourChance = !you && bigError && !!m.lineAfter?.pv.length;
  const better = bestMove && best.pv[0] !== m.uci ? bestMove : undefined;
  const bestLine = playLine(m.fenBefore, best?.pv, color);
  const bestGain = bestLine?.gain ?? 0;
  const already =
    !!reply?.captured &&
    reply.to !== played.to &&
    wasAlreadyHanging(m.fenBefore, reply);
  const line = playLine(
    m.fenBefore,
    [m.uci, ...(m.lineAfter?.pv ?? [])],
    color
  );
  const hangs =
    !!reply?.captured &&
    VALUE[reply.captured] >= 3 &&
    // a trade isn't a hanging piece: it has to cost something in the end
    atRisk(after, reply.to) > 0 &&
    !(played.captured && VALUE[played.captured] >= VALUE[reply.captured]) &&
    !(line && line.moves.length > 1 && line.gain > -2);

  let why: string | undefined;
  let extra: string | undefined; // one more thought, when there's a good one

  if (mateAfter && mateAfter < 0) {
    const n = -mateAfter;
    const me = coachPlays ? "me" : O;
    why =
      winBefore < 15
        ? `${you ? "This was a lost game already" : `${S} was losing anyway`}, but now ${me} can force checkmate${n > 1 ? ` in ${n}` : ""}.`
        : coachPlays || !reply
          ? `This lets ${me} force checkmate${n > 1 ? ` in ${n}` : ""}.`
          : yourChance
            ? n > 1
              ? `Now you can force checkmate, in ${n} moves.`
              : "Now there's a checkmate for you, right away."
            : n > 1
              ? `Now ${O} can force checkmate in ${n}. The first step is to ${toDo(reply)}.`
              : `Now ${O} can ${toDo(reply)}, and that's checkmate.`;
  } else if (
    mateBefore &&
    mateBefore > 0 &&
    !(mateAfter && mateAfter > 0) &&
    bestMove
  ) {
    why = you
      ? mateBefore === 1
        ? `You could ${toDo(bestMove)} here, and that's checkmate.`
        : `You had a checkmate in ${mateBefore} here. The first step was to ${toDo(bestMove)}.`
      : `${S} had a checkmate${mateBefore > 1 ? ` in ${mateBefore}` : ""} and didn't see it.`;
    if (!you) extra = say(["Lucky escape!", "You got away with one."], 1);
  } else if (hangs && reply?.captured) {
    const lost = PIECE_NAME[reply.captured];
    const taker = `${coachPlays ? "my" : you ? "the" : "your"} ${PIECE_NAME[reply.piece]}`;
    const can = `${cap(O)} can take it with ${taker}.`;
    const hung = ++notes.hung[color];
    if (yourChance)
      why = explain([
        already
          ? `The ${lost} on ${reply.to} was in danger, and it still is.`
          : reply.to === played.to
            ? `The ${lost} isn't safe on ${reply.to}.`
            : `That leaves the ${lost} on ${reply.to} without enough protection.`,
        already
          ? `${S} forgot about the ${lost} on ${reply.to}.`
          : `Look at the ${lost} on ${reply.to}. Is anyone looking after it?`,
      ]);
    else if (reply.to === played.to)
      why = coachPlays
        ? `I can just take your ${lost} with ${taker}.`
        : explain([
            `${cap(O)} can just take ${P} ${lost} with ${taker}.`,
            `${cap(P)} ${lost} isn't safe on ${reply.to}: ${O} can take it with ${taker}.`,
          ]);
    else
      why = already
        ? `${cap(P)} ${lost} on ${reply.to} is still in danger. ${can}`
        : `That leaves ${P} ${lost} on ${reply.to} open. ${can}`;
    // Even the engine's best move loses material: there was no full rescue,
    // so this move only made a bad situation a little worse.
    if (
      already &&
      !coachPlays &&
      better &&
      bestLine &&
      bestGain < 0 &&
      -bestGain < VALUE[reply.captured]
    )
      extra = `Nothing saves everything here. ${you ? `If you ${toDo(better)}, you still lose` : "Even the best move loses"} ${materialName(bestLine.moves, color === "w" ? "b" : "w")}, but that's less than this.${
        m.earlierError
          ? ` The real trouble started a move earlier, with ${m.earlierError}.`
          : ""
      }`;
    else if (you && !coachPlays && hung > 1)
      extra = say(
        [
          hung === 2
            ? "That's the second time a piece was left open."
            : `That's ${hung} times now that a piece was left open.`,
          "Same story as before: check what can be taken before you move.",
          "Before you let go of a piece, look at what your opponent can take.",
        ],
        1
      );
    notes.loose = { ply, square: reply.to };
  } else if (reply) {
    const fork = safeFork(reply);
    if (fork.length >= 2) {
      const both = list(fork.map((p) => PIECE_NAME[p]));
      why = coachPlays
        ? `It allows ${reply.san}, forking the ${both}.`
        : yourChance
          ? `Now there's a square for your ${PIECE_NAME[reply.piece]} where it attacks the ${both} together.`
          : `Now ${O} can ${toDo(reply)} and attack your ${both} together.`;
    }
  }

  if (!why && better) {
    const fork = safeFork(better);
    // Taking back what was just lost doesn't win anything.
    const last = notes.moves.at(-2) ?? m.previous;
    const takesBack =
      !!better.captured &&
      !!last?.captured &&
      last.to === better.to &&
      (bestGain <= VALUE[last.captured] ||
        VALUE[better.captured] <= VALUE[last.captured]);
    // "The pawn" is no help when both were pawns.
    const other =
      better.piece === played.piece
        ? `${PIECE_NAME[better.piece]} on ${better.from}`
        : PIECE_NAME[better.piece];
    // The right idea with the wrong piece.
    if (better.captured && played.captured && better.to === played.to)
      why = you
        ? explain([
            `Right idea, but take with the ${other} next time.`,
            `Taking there is right. I'd just use the ${other}.`,
          ])
        : `It was better for ${S} to take with the ${other}.`;
    else if (takesBack)
      why = `It was better ${you ? "" : `for ${S} `}to take back with the ${PIECE_NAME[better.piece]}.`;
    // Only "won" if the line really ends up ahead: Nxd4 exd4 is just a trade.
    else if (
      better.captured &&
      VALUE[better.captured] >= 3 &&
      bestGain >= VALUE[better.captured]
    ) {
      const prize = `${PIECE_NAME[better.captured]} on ${better.to}`;
      why = you
        ? say([
            `You could have won the ${prize} with your ${PIECE_NAME[better.piece]}.`,
            `There was a ${prize} waiting for you. Your ${PIECE_NAME[better.piece]} could take it.`,
          ])
        : `${S} could have won your ${prize}.`;
      if (!you) extra = say(["You got away with one.", "Lucky escape!"], 1);
    } else if (fork.length >= 2) {
      const both = list(fork.map((p) => PIECE_NAME[p]));
      why = you
        ? `You could ${toDo(better)} here and attack the ${both} together.`
        : `${S} could have attacked your ${both} together.`;
    }
  }

  why ??= reasonFromLines(m, played, better, S, P, O, explain);
  why ??= better && reasonFromIdeas(m, played, better, P, say);

  if (!why && better) {
    const other = toDo(better);
    const answer = playUci(better.after, best.pv[1]);
    const earlier = m.moves ?? notes.moves;
    const idea = point(
      better,
      you,
      answer && playUci(answer.after, best.pv[2]),
      earlier
    );
    // The same idea only counts when the piece could stay there.
    const same =
      !!idea &&
      reply?.to !== played.to &&
      idea === point(played, you, undefined, earlier);
    const because = same ? undefined : idea;
    // What the other side can do now, and couldn't have after the better move.
    const problem = allowed(reply, better, {
      name: coachPlays ? "I" : O,
      your: you ? P : "the",
    });
    // Your opponent's small slips need no lesson.
    if (coachPlays && !bigError)
      why = explain([
        `Not bad, but I'd ${other}.`,
        `I'd rather ${other} there.`,
        `It was a bit better to ${other}.`,
      ]);
    else if (because)
      why = explain(
        you
          ? [
              `I'd ${other} instead: ${because}.`,
              `It was a good moment to ${other}: ${because}.`,
              `What about this idea: ${other}? ${cap(because)}.`,
              `You had a stronger move here: ${other}. ${cap(because)}.`,
            ]
          : [
              `I thought ${S} would ${other}: ${because}.`,
              `It was better for ${S} to ${other}: ${because}.`,
            ]
      );
    // When that's you, you get to find it yourself.
    else if (problem && yourChance)
      why = `${S} had something to stop here, and didn't.`;
    else if (problem)
      why = `Now ${problem}. ${you ? `I'd ${other} instead` : `It was better to ${other}`}.`;
    else if (same && !/check/.test(idea))
      why = you
        ? `That's the right idea, but there was a better way to do it: ${other}.`
        : `${S} had the right idea, but there was a better way to do it: ${other}.`;
    // No reason that fits in a sentence: he says so instead of being vague.
    else
      why = explain(
        you
          ? [
              ...(line && line.gain >= 0
                ? [
                    `Nothing gets lost right away, but the computer likes another move better: ${other}.`,
                  ]
                : []),
              `I can't give you one simple reason here. The computer would ${other}.`,
              bigError
                ? `This one is hard to see: the computer would ${other}, and it says that's a lot better.`
                : `A small thing: the computer would ${other}. Don't worry if you can't see why.`,
            ]
          : [
              `The computer would ${other} here, but the reason is hard to see.`,
              `Not ${S}'s best, though it's hard to see why. The computer would ${other}.`,
            ]
      );
  }

  // What it does to the game, or a word to the student.
  if (!extra && !coachPlays) {
    const from = forStudent(winBefore);
    const to = forStudent(winAfter);
    extra = !bigError
      ? undefined
      : you
        ? from >= 75 && to >= 75
          ? say(["You're still winning, so it's not a disaster."], 1)
          : from >= 70 && to < 40
            ? say([`You were winning, and now ${Rival} is better.`], 1)
            : from >= 70 && to < 60
              ? say(["You were winning, and now it's about even."], 1)
              : from >= 40 && to <= 25
                ? say([`Now ${Rival} has the better game.`], 1)
                : undefined
        : !yourChance
          ? undefined
          : from <= 25 && to >= 70
            ? say(
                ["What a turnaround: you were losing, and now you're winning!"],
                1
              )
            : from <= 25 && to >= 40
              ? say(["And just like that, you're back in the game."], 1)
              : from < 60 && to >= 75
                ? say(["This could be your moment."], 1)
                : undefined;
  }
  if (!extra && yourChance)
    extra = say(
      [
        "What would you play now?",
        "Can you see how to use it?",
        "Take a moment here. This is a chance.",
        "Your chance!",
      ],
      1
    );

  const missedWin =
    (!!mateBefore && mateBefore > 0 && !(mateAfter && mateAfter > 0)) ||
    (winBefore >= 70 && winAfter <= 50);
  const meme: CoachMeme | undefined =
    you && bigError && missedWin
      ? "headinhands"
      : you && cls === MoveClassification.Blunder
        ? "facepalm"
        : undefined;

  const lead = coachPlays
    ? cls === MoveClassification.Blunder
      ? say(["Ouch.", "Oh no.", "Oops."])
      : cls === MoveClassification.Mistake
        ? say(["Hmm.", "Not quite."])
        : undefined
    : undefined;
  if (why && !coachPlays)
    why = withIntent(played, notes.moves.at(-2), you, why, say);
  const text = [lead, why, extra].filter(Boolean).join(" ");
  return { mood, meme, text: text || (coachPlays ? "" : "Not quite.") };
};

// Starts an explanation from what the move did or was trying to do, when
// that's plain to see: "You're going after the rook on a8, but …". What it
// took comes first; a threat is only worth a word when it took nothing.
const withIntent = (
  played: Move,
  last: Move | undefined,
  you: boolean,
  why: string,
  say: Say
) => {
  if (
    /^(Look|Nothing|I |I'd|What|Right|Taking|Is |A small|That's |Not )|, but /.test(
      why
    )
  )
    return why;
  const Mover = you ? "You" : played.color === "w" ? "White" : "Black";
  const hit = newlyAttacked(played, played.color === "w" ? "b" : "w");
  const taken = played.captured && PIECE_NAME[played.captured];
  const back = !!last?.captured && last.to === played.to;
  let options: string[] = [];
  if (taken)
    options = !you
      ? [
          `${Mover} takes ${back ? "back" : `your ${taken}`}, but`,
          `${Mover} gets your ${taken}, but`,
        ]
      : back
        ? ["It's natural to take back, but", "You take back, but"]
        : taken !== "pawn"
          ? [
              `You take the ${taken}, but`,
              `I see why you took the ${taken}, but`,
            ]
          : /could have won/.test(why)
            ? []
            : [
                "That pawn was tempting, but",
                "I get why you took the pawn, but",
              ];
  else if (hit)
    options = you
      ? [
          `You're going after the ${PIECE_NAME[hit.type]} on ${hit.square}, but`,
          `I see the attack on the ${PIECE_NAME[hit.type]}, but`,
        ]
      : [`${Mover} attacks your ${PIECE_NAME[hit.type]} on ${hit.square}, but`];
  else if (you && played.san.includes("+"))
    options = ["A check always looks good, but"];
  const start = say(options, 1);
  if (!start) return why;
  // "Black takes back, but could have had a pawn there."
  if (!you && why.startsWith(`${Mover} `))
    return `${start} ${why.slice(Mover.length + 1)}`;
  return `${start} ${/^(White|Black|I)\b/.test(why) ? why : why.charAt(0).toLowerCase() + why.slice(1)}`;
};

// What he says about every move of a reviewed game, in order: he remembers
// what happened, and the same review always reads the same.
export const reviewGame = (g: {
  moves: Move[];
  positions: PositionEval[];
  student: "w" | "b";
  level?: "club" | "advanced";
  drawRule?: "repetition" | "fifty"; // how the last move ended the game
}): (Commentary | undefined)[] => {
  const notes = newNotes();
  const named = new Set<string>();
  return g.moves.map((move, i) => {
    notes.moves.push(move);
    const before = g.positions[i];
    const now = g.positions[i + 1];
    if (!before || !now) return undefined;
    // An opening's name, the first time it comes up. The first two moves have
    // names too, but nobody needs to hear about the King's Pawn Game.
    const name = now.opening?.split(":")[0];
    const isNew = !!name && !named.has(name);
    if (name) named.add(name);
    const theirLast = g.positions[i - 1]?.moveClassification;
    const slipped =
      i >= 2 &&
      (theirLast === MoveClassification.Mistake ||
        theirLast === MoveClassification.Blunder);
    return getCommentary({
      fenBefore: move.before,
      uci: move.lan,
      classification: now.moveClassification,
      linesBefore: before.lines,
      lineAfter: now.lines[0],
      newOpening: isNew && i >= 2 && !/Pawn Game/.test(name) ? name : undefined,
      isStudent: move.color === g.student,
      drawRule: i === g.moves.length - 1 ? g.drawRule : undefined,
      level: g.level,
      earlierError: slipped
        ? `${moveNumber(g.moves[i - 2])}${move.color === "b" ? "..." : "."} ${g.moves[i - 2].san}`
        : undefined,
      notes,
    });
  });
};

// Why the engine's first choice is the best move in a position, in a sentence
// or two, whether or not it was played. Only what the lines and the board show.
export const bestMoveReason = (m: {
  fenBefore: string;
  lines: LineEval[]; // engine lines before the move, best first
  isStudent: boolean; // say "your", or "the"
  earlier?: Move[]; // the game up to this position
  // The game's move from here, when there is one.
  played?: {
    uci: string;
    classification?: MoveClassification;
    lineAfter?: LineEval;
  };
}): string => {
  const plain = "There's no one big reason here. Watch where it leads.";
  const [best, second] = m.lines;
  const move = playUci(m.fenBefore, best?.pv[0]);
  if (!move) return plain;
  if (move.san.endsWith("#")) return "It's checkmate.";
  const { color } = move;
  const mate = moverMate(best, color);
  if (mate && mate > 0) return `It forces checkmate in ${mate}.`;
  if (mate)
    return "Checkmate can't be stopped, but this holds out the longest.";
  if (new Chess(m.fenBefore).moves().length === 1)
    return "It's the only legal move.";

  // Material is counted from where the exchange under way began.
  const earlier = m.earlier ?? [];
  let from = earlier.length;
  let first = move;
  while (
    from > 0 &&
    first.captured &&
    earlier[from - 1].captured &&
    earlier[from - 1].to === first.to
  )
    first = earlier[--from];
  const startFen = from < earlier.length ? earlier[from].before : m.fenBefore;
  const owed = materialOf(m.fenBefore, color) - materialOf(startFen, color);
  const exchange = earlier.slice(from);
  const line = playLine(m.fenBefore, best.pv, color);
  const net = line && line.gain + owed;
  const takes = exchange.length > 0 ? exchange.at(-1)!.captured : undefined;
  const threat = point(move, m.isStudent, undefined, earlier);

  if (line && net !== undefined && net >= 1) {
    const won = materialName([...exchange, ...line.moves], color);
    if (takes) return `It takes back and ends up winning ${won}.`;
    if (move.captured) {
      const piece = PIECE_NAME[move.captured];
      return won.includes(piece)
        ? `It wins ${won}.`
        : `It takes the ${piece} and ends up winning ${won}.`;
    }
    // A quiet move only gets the credit when it threatens something itself.
    if (threat && /^it (attacks|comes with check|goes after)/.test(threat))
      return `${cap(threat)}, and that ends up winning ${won}.`;
  }
  if (takes) return `It takes back the ${PIECE_NAME[takes]}.`;

  const played =
    m.played && m.played.uci !== best.pv[0]
      ? playUci(m.fenBefore, m.played.uci)
      : undefined;
  const wasError =
    !!m.played?.classification &&
    ERROR_CLASSES.includes(m.played.classification);
  if (played && wasError) {
    // What the game's move lost, or let the other side do.
    const after = m.played!.lineAfter?.pv ?? [];
    const lost = playLine(m.fenBefore, [m.played!.uci, ...after], color);
    if (lost && net !== undefined && lost.gain + owed < 0) {
      const what = materialName(lost.moves, color === "w" ? "b" : "w");
      if (net >= 0) return `Unlike ${played.san}, it doesn't lose ${what}.`;
      if (net > lost.gain + owed) return `It loses less than ${played.san}.`;
    }
    const problem = allowed(playUci(played.after, after[0]), move, {
      name: color === "w" ? "Black" : "White",
      your: m.isStudent ? "your" : "the",
    });
    if (problem)
      return `After ${played.san}, ${problem}. This doesn't allow that.`;
  }

  const fork = safeFork(move);
  if (fork.length >= 2)
    return `It attacks the ${list(fork.map((p) => PIECE_NAME[p]))} at the same time.`;
  const reply = playUci(move.after, best.pv[1]);
  const idea = point(
    move,
    m.isStudent,
    reply && playUci(reply.after, best.pv[2]),
    earlier
  );
  if (idea)
    return idea.startsWith("then ")
      ? "It gets ready to castle."
      : `${cap(idea)}.`;
  if (second && moverWin(best, color) - moverWin(second, color) >= 10)
    return "Every other move is clearly worse.";
  return plain;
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
