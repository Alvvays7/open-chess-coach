import { Chess } from "chess.js";
import { atom } from "jotai";
import { setGameHeaders } from "@/lib/chess";
import { Hint } from "@/lib/coachHints";
import { GameNotes } from "@/lib/coachSummary";
import { CoachMeme, CoachMood } from "@/lib/commentary";
import { COACH_NAME } from "@/lib/playCoach";
import { Color, MoveClassification } from "@/types/enums";
import { CurrentPosition } from "@/types/eval";

// What the coach is saying.
export interface CoachTalk {
  mood: CoachMood;
  meme?: CoachMeme;
  icon?: MoveClassification;
  text: string;
  note?: string; // the second bubble: his own move, or the rest of a hint
  threat?: string; // the move he warns you about, as a red arrow
  hint?: Hint;
  tookBack?: boolean; // he already spoke about his move here
}

// The coach stopped the game after a costly move, before replying to it.
export interface Stop {
  fen: string;
  fenBefore: string;
  explained: CoachTalk; // what was wrong, for when you play on
  answer?: "take back" | "play on";
}

// A game that starts from a review ("Play from here"): its position, what he
// says first, and the way back to the same move.
export interface From {
  fen: string;
  intro: string;
  pgn: string; // the reviewed game
  board: string; // the board you left, as a PGN; empty at the start
  whiteAtBottom: boolean;
}

export interface Match extends GameNotes {
  you: Color;
  elo: number;
  talk: CoachTalk;
  stop?: Stop;
  over?: boolean;
  from?: From;
  said?: string[]; // what he brought up from earlier games (memory.ts)
}

export const coachGameAtom = atom(new Chess());
export const coachBoardAtom = atom<CurrentPosition>({});
export const matchAtom = atom<Match | null>(null); // null: not started
// The same game is being played in another tab: this one only shows it.
export const elsewhereAtom = atom(false);

export const newCoachGame = (you: Color, elo: number, fen?: string): Chess => {
  const coach = { name: COACH_NAME, rating: elo };
  const student = { name: "You" };
  return setGameHeaders(new Chess(fen), {
    white: you === Color.White ? student : coach,
    black: you === Color.White ? coach : student,
  });
};

// The game survives a reload, or a phone closing the page, until you start
// the next one or open it in Game Review.
export const SAVED_KEY = "coach-game";

const saved = () => window.localStorage.getItem(SAVED_KEY);
// What was saved when this tab last looked. If that changed since, another tab
// went on with the game, and this one must not write over its moves.
let known: string | null = null;
const TAB = Math.random().toString(36).slice(2);

export const changedElsewhere = () => saved() !== known;

export const saveMatch = (game: Chess, match: Match) => {
  try {
    window.localStorage.setItem(
      SAVED_KEY,
      JSON.stringify({ match, moves: game.history(), tab: TAB })
    );
  } catch (e) {
    console.error("Could not save the game", e); // storage is full
  }
  known = saved();
};

export const forgetMatch = () => {
  window.localStorage.removeItem(SAVED_KEY);
  known = null;
};

export const loadMatch = () => {
  known = saved();
  return peekAtMatch();
};

// Only looks: this tab doesn't take the game over.
export const peekAtMatch = (): { game: Chess; match: Match } | undefined => {
  try {
    const { match, moves } = JSON.parse(saved() ?? "") as {
      match: Match;
      moves: string[];
    };
    if (!match.talk.text) return undefined;
    const game = newCoachGame(match.you, match.elo, match.from?.fen);
    moves.forEach((move) => game.move(move));
    return { game, match };
  } catch {
    return undefined; // nothing saved, or not readable
  }
};

// The game against him that isn't finished yet, if there is one.
export const unfinishedMatch = () => {
  const saved = peekAtMatch();
  return saved && !saved.match.over && saved.game.history().length
    ? saved
    : undefined;
};

export const startFromAtom = atom(
  null,
  (_get, set, you: Color, elo: number, from: From) => {
    const game = newCoachGame(you, elo, from.fen);
    const match: Match = {
      you,
      elo,
      from,
      talk: { mood: "happy", text: from.intro },
    };
    saveMatch(game, match);
    set(elsewhereAtom, false);
    set(coachGameAtom, game);
    set(matchAtom, match);
  }
);
