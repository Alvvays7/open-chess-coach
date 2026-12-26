import { beforeEach, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  clearHistory,
  CoachError,
  loadHistory,
  saveLiveMistakes,
} from "@/lib/coachHistory";
import {
  closingAdvice,
  GameNotes,
  noteMove,
  summarize,
} from "@/lib/coachSummary";
import { loadPuzzles } from "@/lib/practice";
import { Color, MoveClassification as C } from "@/types/enums";
import { LineEval } from "@/types/eval";

const line = (pv: string[], cp: number): LineEval => ({
  pv,
  cp,
  depth: 16,
  multiPv: 1,
});
const play = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game;
};
// Notes after your last move, rated like this.
const note = (
  notes: GameNotes,
  moves: string,
  classification: C,
  after = line(["e7e5"], 20)
) => {
  const game = play(moves);
  const last = game.history({ verbose: true }).at(-1)!;
  return noteMove(notes, game, {
    fenBefore: last.before,
    uci: last.lan,
    classification,
    linesBefore: [line(["d2d4"], 40)],
    lineAfter: after,
    isStudent: true,
  });
};
const hangsQueen = (notes: GameNotes = {}) =>
  note(notes, "e4 d6 Qg4", C.Blunder, line(["c8g4"], -800));

describe("the coach's notes on a live game", () => {
  it("turns a mistake into a puzzle", () => {
    const [error] = hangsQueen().mistakes!;
    expect(error).toMatchObject({ ply: 3, label: "2. Qg4", color: "w" });
    expect(error.goodMoves).toEqual(["d2d4"]);
    expect(error.tags).toContain("hung-piece");
    expect(error.winLoss).toBeGreaterThan(20);
  });

  it("remembers a mistake you took back, once, but not its rating", () => {
    let notes = hangsQueen();
    notes = hangsQueen(notes);
    notes = note(notes, "e4 d6 d4", C.Best);
    expect(notes.mistakes).toHaveLength(1);
    expect(summarize(play("e4 d6 d4"), notes)).toMatchObject({
      rated: 1,
      good: 1,
      mistakes: 0,
    });
  });

  it("counts only moves that stayed on the board, and names the best", () => {
    const notes: GameNotes = {
      ratings: { 1: C.Opening, 3: C.Perfect, 5: C.Inaccuracy, 7: C.Blunder },
    };
    expect(summarize(play("e4 e5 Nf3 Nc6 Bb5 a6"), notes)).toEqual({
      rated: 3,
      good: 2,
      mistakes: 0,
      best: { label: "2. Nf3", rating: C.Perfect },
    });
  });
});

describe("his closing advice", () => {
  const error = (...tags: string[]) => ({ tags }) as CoachError;
  const long = play("e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O h3 h6 Re1 a6");

  it("is about what went wrong most often", () => {
    const mistakes = [
      error("missed-fork"),
      error("hung-piece"),
      error("hung-piece", "opening"),
    ];
    expect(closingAdvice(long, Color.White, { mistakes })).toBe(
      "Before each move, look at what I can take. It came up twice."
    );
  });

  it("has a word for a clean game, but not for a very short one", () => {
    expect(closingAdvice(long, Color.White, {})).toMatch(/one big mistake/);
    expect(closingAdvice(play("e4 e5"), Color.White, {})).toBeUndefined();
  });
});

describe("mistakes from live games", () => {
  beforeEach(() => window.localStorage.clear());

  it("reach Practice, but never your stats", () => {
    const game = {
      id: "live",
      student: "w" as const,
      errors: hangsQueen().mistakes!,
      pgn: play("e4 d6 Qg4").pgn(),
    };
    saveLiveMistakes(game);
    saveLiveMistakes(game); // the same game, after a reload
    expect(loadPuzzles().map((p) => [p.id, p.live])).toEqual([
      ["live:3", true],
    ]);
    expect(loadHistory()).toEqual([]);

    clearHistory();
    expect(loadPuzzles()).toEqual([]);
  });
});
