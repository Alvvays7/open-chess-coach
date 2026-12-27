// Playing a live game against the coach: how strong he plays, and when he
// stops the game to let you think again. Everything here is plain logic; the
// game itself runs in sections/playCoach.
import { Chess } from "chess.js";
import { atRisk, PIECE_NAME, playUci, safeFork } from "@/lib/boardFacts";
import { CommentaryInput, getMistakeTags } from "@/lib/commentary";
import { MoveClassification } from "@/types/enums";

export const COACH_NAME = "Coach";

// These games don't count in your stats: the coach's warnings and take-backs
// would make you look better than you played.
export const isCoachGame = (game: Chess): boolean => {
  const { White, Black } = game.getHeaders();
  return (
    (White === "You" && Black === COACH_NAME) ||
    (White === COACH_NAME && Black === "You")
  );
};

// ---- how strong he plays -----------------------------------------------------

export type LevelName = "Easy" | "Medium" | "Hard";

// All in Chess.com rapid ratings, like the Roadmap.
const WEAKEST = 300;
const STRONGEST = 3000;
const STEP = 250;
const NEW_PLAYER = 700; // Medium, when your rating isn't known

// Three levels around your rating.
export const coachLevels = (rating = NEW_PLAYER): Record<LevelName, number> => {
  const medium = Math.min(
    Math.max(Math.round(rating / 50) * 50, WEAKEST + STEP),
    STRONGEST - STEP
  );
  return { Easy: medium - STEP, Medium: medium, Hard: medium + STEP };
};

// The level closest to yours, or Easy when your rating isn't known.
export const yourLevel = (rating?: number): LevelName => {
  if (rating === undefined) return "Easy";
  const levels = Object.entries(coachLevels(rating)) as [LevelName, number][];
  const away = (elo: number) => Math.abs(elo - rating);
  return levels.reduce((a, b) => (away(b[1]) < away(a[1]) ? b : a))[0];
};

// Up to here he picks moves like a person of that rating (lib/humanMoves.ts).
// Above it he plays as Stockfish set to an Elo, which runs a little higher
// than Chess.com's ratings (measured in docs/CALIBRATION.md).
const HUMAN_UP_TO = 1500;
const STOCKFISH_AHEAD = 150;

export const stockfishElo = (rating: number): number | undefined =>
  rating > HUMAN_UP_TO ? rating + STOCKFISH_AHEAD : undefined;

// ---- when he stops the game --------------------------------------------------

export interface Warning {
  text: string;
  threat?: string; // the move he'd punish it with, for the red arrow
}

// What he says about a move costly enough to stop the game for. He shows the
// danger, never the move you should have played.
export const stopWarning = (
  move: CommentaryInput & { endsInDraw?: boolean }
): Warning | undefined => {
  const blunder = move.classification === MoveClassification.Blunder;
  if (!blunder && move.classification !== MoveClassification.Mistake) return;

  if (move.endsInDraw)
    return {
      text: "Hold on. That ends the game in a draw, and you were better. Want to look for something else?",
    };

  const tags = getMistakeTags(move);
  const mateIn = Math.abs(move.lineAfter?.mate ?? Infinity);
  const threat = move.lineAfter?.pv[0];
  const played = playUci(move.fenBefore, move.uci);
  const reply = played && playUci(played.after, threat);

  if (tags.includes("allowed-mate") && mateIn <= 3)
    return {
      text:
        mateIn === 1
          ? "Careful! I can checkmate you next move."
          : "Careful, look at your king. I'm close to checkmate.",
      threat,
    };
  // Only when I'd really win it: not when it's a trade on the way to more.
  if (
    tags.includes("hung-piece") &&
    reply?.captured &&
    atRisk(new Chess(reply.before), reply.to) > 0
  ) {
    const taken = PIECE_NAME[reply.captured];
    return {
      text:
        reply.to === played?.to
          ? `Careful! I can take your ${taken} there.`
          : `Careful! I can take your ${taken} on ${reply.to}.`,
      threat,
    };
  }
  if (tags.includes("allowed-fork") && reply && safeFork(reply).length > 1)
    return {
      text: "Hold on. I can attack two of your pieces at once.",
      threat,
    };

  // Smaller slips with nothing concrete to find aren't worth stopping for.
  if (!blunder) return;
  if (tags.includes("missed-mate"))
    return {
      text: "Wait, don't rush. You had a forced checkmate there. Can you find it?",
    };
  if (tags.includes("missed-material"))
    return {
      text: "Hold on. There was something better to take. Can you find it?",
    };
  return {
    text: "Wait a second. That gives a lot away. This is what I'd play next.",
    threat,
  };
};
