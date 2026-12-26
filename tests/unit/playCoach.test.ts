import { beforeEach, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { skillLevelForElo } from "@/lib/engine/uciEngine";
import {
  coachLevels,
  isCoachGame,
  stockfishElo,
  stopWarning,
  yourLevel,
} from "@/lib/playCoach";
import {
  forgetMatch,
  loadMatch,
  Match,
  newCoachGame,
  saveMatch,
} from "@/sections/playCoach/states";
import { Color, MoveClassification } from "@/types/enums";
import { LineEval } from "@/types/eval";

const line = (
  pv: string[],
  score: { cp?: number; mate?: number }
): LineEval => ({
  pv,
  depth: 16,
  multiPv: 1,
  ...score,
});

describe("how strong the coach plays", () => {
  it("offers three different levels around your rating", () => {
    expect(coachLevels(1804)).toEqual({ Easy: 1550, Medium: 1800, Hard: 2050 });
    expect(coachLevels(620)).toEqual({ Easy: 350, Medium: 600, Hard: 850 });
  });

  it("stays in a sensible range, also for a new player", () => {
    expect(coachLevels(100)).toEqual({ Easy: 300, Medium: 550, Hard: 800 });
    expect(coachLevels(3400).Hard).toBe(3000);
    expect(coachLevels(undefined).Easy).toBeLessThan(500);
  });

  it("starts you on the level closest to yours", () => {
    expect(yourLevel(820)).toBe("Medium");
    expect(yourLevel(250)).toBe("Easy");
    expect(yourLevel(3100)).toBe("Hard");
    expect(yourLevel(undefined)).toBe("Easy");
  });

  it("plays like a person at lower ratings, and as Stockfish above them", () => {
    expect(stockfishElo(400)).toBeUndefined();
    expect(stockfishElo(1200)).toBeUndefined();
    for (const rating of [1600, 2000, 3000]) {
      expect(stockfishElo(rating)).toBeGreaterThanOrEqual(1320);
      expect(stockfishElo(rating)).toBeLessThanOrEqual(3190);
    }
  });

  it("gives Stockfish 11, which has no Elo setting, a matching skill level", () => {
    expect(skillLevelForElo(1320)).toBe(0);
    expect(skillLevelForElo(2000)).toBeGreaterThan(4);
    expect(skillLevelForElo(3190)).toBe(20);
  });
});

describe("when the coach stops the game", () => {
  // 1. e4 d6 2. Qg4 puts the queen where the bishop takes it.
  const start = new Chess();
  ["e4", "d6"].forEach((m) => start.move(m));
  const hangsQueen = {
    fenBefore: start.fen(),
    uci: "d1g4",
    classification: MoveClassification.Blunder,
    linesBefore: [line(["d2d4"], { cp: 40 })],
    lineAfter: line(["c8g4"], { cp: -800 }),
    isStudent: true,
  };

  it("shows the danger, but not what to play instead", () => {
    const warning = stopWarning(hangsQueen);
    expect(warning?.text).toBe("Careful! I can take your queen there.");
    expect(warning?.threat).toBe(hangsQueen.lineAfter?.pv[0]);
  });

  it("points at the king when a quick checkmate is coming", () => {
    // 1. f3 e5 2. g4 allows Qh4#.
    const g = new Chess();
    ["f3", "e5"].forEach((m) => g.move(m));
    expect(
      stopWarning({
        ...hangsQueen,
        fenBefore: g.fen(),
        uci: "g2g4",
        lineAfter: line(["d8h4"], { mate: -1 }),
      })?.text
    ).toBe("Careful! I can checkmate you next move.");
  });

  it("lets good moves and small slips go", () => {
    for (const classification of [
      MoveClassification.Best,
      MoveClassification.Okay,
      MoveClassification.Inaccuracy,
    ])
      expect(stopWarning({ ...hangsQueen, classification })).toBeUndefined();
    // a mistake with nothing concrete to find
    expect(
      stopWarning({
        ...hangsQueen,
        uci: "a2a3",
        classification: MoveClassification.Mistake,
        lineAfter: line(["e7e5"], { cp: -100 }),
      })
    ).toBeUndefined();
  });

  it("says so when the move throws a win away as a draw", () => {
    expect(stopWarning({ ...hangsQueen, endsInDraw: true })?.text).toMatch(
      /ends the game in a draw/
    );
  });
});

describe("a game against the coach", () => {
  beforeEach(() => window.localStorage.clear());
  const match: Match = {
    you: Color.Black,
    elo: 1320,
    talk: { mood: "happy", text: "Good luck!" },
  };

  it("is recognized, so it stays out of your stats", () => {
    expect(isCoachGame(newCoachGame(Color.White, 1320))).toBe(true);
    expect(isCoachGame(newCoachGame(Color.Black, 1320))).toBe(true);
    expect(isCoachGame(new Chess())).toBe(false);
  });

  it("can be picked up again, even before the first move", () => {
    const game = newCoachGame(Color.Black, 1320);
    saveMatch(game, match);
    expect(loadMatch()?.game.history()).toEqual([]);
    game.move("e4");
    game.move("c5");
    saveMatch(game, match);
    const again = loadMatch();
    expect(again?.game.history()).toEqual(["e4", "c5"]);
    expect(again?.game.getHeaders().Black).toBe("You");
    expect(again?.match).toEqual(match);
  });

  it("is kept when it's over, until you leave it", () => {
    saveMatch(newCoachGame(Color.Black, 1320), { ...match, over: true });
    expect(loadMatch()?.match.over).toBe(true);
    forgetMatch();
    expect(loadMatch()).toBeUndefined();
  });

  it("ignores a broken save", () => {
    window.localStorage.setItem("coach-game", '{"match":{},"moves":["zz"]}');
    expect(loadMatch()).toBeUndefined();
  });
});
