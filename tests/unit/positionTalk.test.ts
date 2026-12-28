import { aboutPosition } from "@/lib/positionTalk";
import { getPhase } from "@/lib/gameReport";
import { pliesPlayed } from "@/lib/boardFacts";
import { aboutMyMove } from "@/lib/coachVoice";
import { newCoachGame } from "@/sections/playCoach/states";
import { Color } from "@/types/enums";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

const { White, Black } = Color;
const after = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game.fen();
};
const ITALIAN = after("e4 e5 Nf3 Nc6 Bc4 Bc5");

describe("what he says when you play on from a review", () => {
  it("says who is better, from your side of the board", () => {
    expect(aboutPosition(ITALIAN, White, { cp: 10 })).toMatch(/about even/);
    expect(aboutPosition(ITALIAN, White, { cp: 900 })).toMatch(
      /You're winning/
    );
    expect(aboutPosition(ITALIAN, Black, { cp: 900 })).toMatch(/I'm winning/);
    expect(aboutPosition(ITALIAN, Black, { mate: -3 })).toMatch(
      /You have a forced checkmate/
    );
    expect(aboutPosition(ITALIAN, White, { mate: -3 })).not.toMatch(
      /You have a forced/
    );
  });

  it("only counts the material while there is no engine line", () => {
    expect(aboutPosition(ITALIAN, White)).toMatch(/material is even/);
    const queenUp = "4k3/8/8/8/8/8/4P3/3QK3 b - - 0 40";
    expect(aboutPosition(queenUp, White)).toMatch(/You have more material/);
    expect(aboutPosition(queenUp, Black)).toMatch(/I have more material/);
  });

  it("names a piece only when it really can be taken", () => {
    const attacked = after("e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5");
    expect(aboutPosition(attacked, White, { cp: -50 })).toMatch(
      /Your (knight on e5|pawn on g2) is under attack/
    );
    expect(aboutPosition(ITALIAN, White, { cp: 10 })).not.toMatch(/attack/);
  });

  it("notices check, the endgame and an uncastled king", () => {
    expect(
      aboutPosition(after("e4 e5 Qh5 Nc6 Qxf7+"), Black, { cp: 500 })
    ).toMatch(/You're in check/);
    expect(
      aboutPosition("4k3/pp6/8/8/8/8/PP6/4K3 w - - 0 40", White, { cp: 0 })
    ).toMatch(/bring your king/);
    expect(aboutPosition(ITALIAN, White, { cp: 10 })).toMatch(/king safe/);
  });

  it("says whose move it is, and which move you're taking back", () => {
    expect(aboutPosition(ITALIAN, White, { cp: 10 })).toMatch(/Your move\.$/);
    expect(aboutPosition(ITALIAN, Black, { cp: 10 })).toMatch(
      /I'll go first\.$/
    );
    expect(aboutPosition(ITALIAN, White, { cp: 10 }, "Ng5")).toMatch(
      /^We're back to just before Ng5\./
    );
  });
});

describe("a game against him from a position", () => {
  it("keeps the side to move, castling, en passant and the move number", () => {
    const fens = [
      after("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O"),
      after("e4 a6 e5 d5"), // exd6 en passant
      "8/P6k/8/8/8/8/7K/8 w - - 3 60",
    ];
    for (const fen of fens)
      expect(newCoachGame(White, 1320, fen).fen()).toBe(fen);
    const game = newCoachGame(White, 1320, fens[1]);
    game.move("exd6");
    // A saved PGN brings the same position back.
    const again = new Chess();
    again.loadPgn(game.pgn());
    expect(again.fen()).toBe(game.fen());
    expect(game.pgn()).toMatch(/3\. exd6/);
  });

  it("knows how far the game is, not only how long you've played on", () => {
    const fen = "r4rk1/ppp2ppp/8/8/8/2N5/PPP2PPP/R4RK1 w - - 0 20";
    const game = newCoachGame(Black, 1320, fen);
    expect(pliesPlayed(game)).toBe(38);
    expect(getPhase(pliesPlayed(game), fen, false)).not.toBe("opening");
    game.move("Nd5");
    expect(aboutMyMove(game, false)).not.toMatch(/bringing|join/);
  });
});
