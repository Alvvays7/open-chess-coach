// What the coach says while you play him. He's your opponent, so he talks as
// "I", in one short thought about what a move does. Everything he says is read
// off the board or the engine's lines, so it's always true.
import { Chess, Color, Move, PieceSymbol } from "chess.js";
import { openings } from "@/data/openings";
import {
  Commentary,
  CommentaryInput,
  ERROR_CLASSES,
  forkTargets,
  getCommentary,
  MOOD_BY_CLASS,
  moverMate,
  PIECE_NAME,
  playUci,
} from "@/lib/commentary";
import { danger } from "@/lib/humanMoves";
import { MoveClassification } from "@/types/enums";

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

// A different wording each time something comes up again soon.
const vary = (game: Chess, ...options: string[]) =>
  options[Math.floor(game.history().length / 2) % options.length];

const and = (names: string[]) => names.join(" and ");

// The most valuable piece of `owner` that the last move put in danger.
export const newlyAttacked = (move: Move, owner: Color) => {
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  return after
    .board()
    .flat()
    .flatMap((p) => (p && p.color === owner ? [p] : []))
    .filter(
      (p) =>
        PIECE_VALUE[p.type] >= 3 &&
        danger(after, p.square, owner) > 0 &&
        danger(before, p.square, owner) === 0
    )
    .sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type])[0];
};

// A piece of the mover's that was in danger, stayed put, and is now safe.
export const newlySafe = (move: Move, worth = 3) => {
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  return before
    .board()
    .flat()
    .flatMap((p) => (p && p.color === move.color ? [p] : []))
    .find(
      (p) =>
        PIECE_VALUE[p.type] >= worth &&
        p.square !== move.from &&
        danger(before, p.square, move.color) > 0 &&
        danger(after, p.square, move.color) === 0
    );
};

const openingNames = new Map(openings.map((o) => [o.fen, o.name]));

const openingName = (fen: string) => openingNames.get(fen.split(" ")[0]);

// The last opening the game went through, for the top of the move list.
export const currentOpening = (game: Chess): string | undefined =>
  game
    .history({ verbose: true })
    .map((m) => openingName(m.after))
    .filter(Boolean)
    .at(-1);

// The opening's name, the first time it comes up. The first two moves have
// names too, but nobody needs to hear about the King's Pawn Game every time.
const newOpening = (game: Chess): string | undefined => {
  const names = game
    .history({ verbose: true })
    .map((m) => openingName(m.after)?.split(":")[0]);
  const name = names.at(-1);
  const isNew = !!name && names.indexOf(name) === names.length - 1;
  return names.length > 2 && isNew ? name : undefined;
};

export const castles = (m: Move) =>
  m.isKingsideCastle() || m.isQueensideCastle();

// What a good move of yours does.
const whatItDoes = (
  game: Chess,
  move: Move,
  m: CommentaryInput
): string | undefined => {
  if (m.classification === MoveClassification.Forced)
    return "You had no choice there.";
  const mate = moverMate(m.lineAfter, move.color);
  if (mate && mate > 0)
    return mate === 1
      ? "I'm in trouble. You can checkmate me next move."
      : "I'm in trouble now. You have a forced checkmate, so take your time.";
  if (m.classification === MoveClassification.Splendid)
    return "Wow. You gave up material, and it works. I didn't see that coming.";
  if (move.promotion) return `A new ${PIECE_NAME[move.promotion]}! Well done.`;

  const fork = forkTargets(move.after, move.to);
  if (fork.length >= 2)
    return `A fork! You're attacking my ${and(fork.map((p) => PIECE_NAME[p]))} at the same time.`;

  const after = new Chess(move.after);
  const mine = game.history({ verbose: true }).at(-2);
  if (move.captured) {
    if (mine?.captured && mine.to === move.to)
      return vary(
        game,
        "Right, you had to take back.",
        "Fair enough, you take back."
      );
    if (
      danger(after, move.to, move.color) > 0 ||
      m.lineAfter?.pv[0]?.slice(2, 4) === move.to
    )
      return vary(game, "Let's trade, then.", "A trade. Fine by me.");
    return move.captured === "p"
      ? vary(game, "You pick up a pawn.", "That pawn was free. Good eye.")
      : `There goes my ${PIECE_NAME[move.captured]}. Well spotted!`;
  }
  if (m.classification === MoveClassification.Perfect)
    return "Great find. That was the only move that worked.";
  if (castles(move)) return "Good, your king is much safer there.";

  const attacked = newlyAttacked(move, move.color === "w" ? "b" : "w");
  if (attacked)
    return vary(
      game,
      `Now my ${PIECE_NAME[attacked.type]} on ${attacked.square} is under attack.`,
      `You're going after my ${PIECE_NAME[attacked.type]}. I need to do something about that.`
    );
  if (after.inCheck())
    return vary(game, "Check. I have to deal with that.", "Check! Let me see…");

  if (danger(new Chess(move.before), move.from, move.color) > 0)
    return `Good. Your ${PIECE_NAME[move.piece]} was under attack there.`;
  const safe = newlySafe(move);
  if (safe)
    return `Good, that looks after your ${PIECE_NAME[safe.type]} on ${safe.square}.`;

  const opening = newOpening(game);
  if (opening)
    return vary(game, `This is the ${opening}.`, `Ah, the ${opening}.`);

  const early = game.history().length <= 24;
  const firstMove = !game
    .history({ verbose: true })
    .slice(0, -1)
    .some((m) => m.to === move.from);
  if (early && "nb".includes(move.piece) && firstMove)
    return "cdef".includes(move.to[0]) && "3456".includes(move.to[1])
      ? vary(
          game,
          `Your ${PIECE_NAME[move.piece]} is looking at the center from there.`,
          "Good, another piece joins the game."
        )
      : `Your ${PIECE_NAME[move.piece]} is in the game now.`;
  if (
    early &&
    move.piece === "p" &&
    "de".includes(move.to[0]) &&
    "45".includes(move.to[1])
  )
    return "You're taking space in the center.";
  if (move.piece === "r") {
    const pawns = after
      .board()
      .flat()
      .filter((p) => p?.type === "p");
    if (!pawns.some((p) => p?.square[0] === move.to[0]))
      return "Your rook has a clear path on that file.";
  }
  return undefined;
};

export const aboutYourMove = (game: Chess, m: CommentaryInput): Commentary => {
  const move = game.history({ verbose: true }).at(-1)!;
  if (game.isCheckmate())
    return {
      mood: "excited",
      meme: "cool",
      text: "Checkmate! You got me. Well played.",
    };

  const slip = !!m.classification && ERROR_CLASSES.includes(m.classification);
  const said = getCommentary({ ...m, coachPlays: true });
  if (said && (slip || game.isGameOver()))
    return { ...said, text: said.text || "That helps me a little." };

  const best = m.linesBefore[0]?.pv[0];
  const better =
    m.classification === MoveClassification.Okay && best && best !== m.uci
      ? playUci(move.before, best)?.san
      : undefined;
  return {
    mood: m.classification ? MOOD_BY_CLASS[m.classification] : "neutral",
    meme: said?.meme,
    text:
      whatItDoes(game, move, m) ??
      (better
        ? vary(
            game,
            `That works. ${better} was a touch better.`,
            `Fine, though I'd have looked at ${better}.`
          )
        : vary(
            game,
            "Good move.",
            "I'd have played that too.",
            "That makes sense.",
            "Solid. Let me think…"
          )),
  };
};

// Why he made his own move, in a few words.
const whyIMoved = (game: Chess, move: Move): string => {
  const mine = PIECE_NAME[move.piece];
  const ply = game.history().length;

  const opening = newOpening(game);
  if (opening) return `That's the ${opening}.`;
  if (castles(move)) return "Time to get my king safe.";
  if (
    move.piece !== "p" &&
    danger(new Chess(move.before), move.from, move.color) > 0
  )
    return `You were after my ${mine}, so I moved it.`;
  const safe = newlySafe(move, 1);
  if (safe)
    return `I'm looking after my ${PIECE_NAME[safe.type]} on ${safe.square}.`;

  const early = ply <= 24;
  const homeRank = move.color === "w" ? "1" : "8";
  if (early && "nb".includes(move.piece) && move.from[1] === homeRank)
    return vary(
      game,
      `I'm bringing my ${mine} out.`,
      `My ${mine} wants to join in.`
    );
  if (early && "c5 f5 c4 f4".split(" ").includes(move.to) && move.piece === "p")
    return "I'm fighting for the center from the side.";
  if (move.piece === "p")
    return early && "de".includes(move.to[0]) && "45".includes(move.to[1])
      ? "I want some space in the center."
      : vary(
          game,
          "Just a pawn move. What's your plan?",
          "A quiet pawn move. Your turn!",
          "I'm gaining a little space."
        );
  if (move.piece === "q") return "Keep an eye on my queen.";
  if (move.piece === "k") return "I'm moving my king. Your turn.";
  return vary(
    game,
    `I like my ${mine} better on ${move.to}.`,
    `My ${mine} goes to ${move.to}. What would you do now?`,
    `I'm giving my ${mine} a new square.`
  );
};

// What he says about his own move.
export const aboutMyMove = (
  game: Chess,
  slipped: boolean
): string | undefined => {
  const move = game.history({ verbose: true }).at(-1);
  if (!move) return undefined;
  if (slipped)
    return vary(
      game,
      "Hmm, I'm not sure about my last move. Can you use it?",
      "I think I just slipped. Do you see it?",
      "Oops, I may have missed something. Your chance!"
    );

  const yours = game.history({ verbose: true }).at(-2);
  const parts: string[] = [];
  if (move.captured)
    parts.push(
      yours?.captured && yours.to === move.to
        ? "I take back."
        : `I'll take that ${PIECE_NAME[move.captured]}.`
    );
  const fork = forkTargets(move.after, move.to);
  const threat = newlyAttacked(move, move.color === "w" ? "b" : "w");
  if (fork.length >= 2)
    parts.push(
      `That's a fork: I'm attacking your ${and(fork.map((p) => PIECE_NAME[p]))}.`
    );
  else if (game.inCheck()) parts.push("Check!");
  else if (threat)
    parts.push(
      vary(
        game,
        `Watch your ${PIECE_NAME[threat.type]} on ${threat.square}, I'm attacking it.`,
        `I'm after your ${PIECE_NAME[threat.type]} on ${threat.square} now.`
      )
    );
  return parts.length ? parts.join(" ") : whyIMoved(game, move);
};
