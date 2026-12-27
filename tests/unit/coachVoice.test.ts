import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { aboutMyMove, aboutYourMove } from "@/lib/coachVoice";
import { MoveClassification } from "@/types/enums";
import { LineEval } from "@/types/eval";

const line = (pv: string[], cp = 0, mate?: number): LineEval => ({
  pv,
  depth: 16,
  multiPv: 1,
  ...(mate ? { mate } : { cp }),
});

const play = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game;
};

// What he says about the last move of the game, played by you.
const say = (
  moves: string,
  classification = MoveClassification.Best,
  lineAfter = line([]),
  best?: string
) => {
  const game = play(moves);
  const last = game.history({ verbose: true }).at(-1)!;
  return aboutYourMove(game, {
    fenBefore: last.before,
    uci: last.lan,
    classification,
    linesBefore: [line([best ?? last.lan])],
    lineAfter,
    isStudent: true,
  }).text;
};

describe("what the coach says about your move", () => {
  it("says what a good move does, not how good it is", () => {
    expect(say("e4 e5 Nf3")).toMatch(/King's Knight Opening/);
    expect(say("e4 e5 Nf3 Nc6 Bc4 Bc5 O-O")).toMatch(/king is much safer/);
    expect(say("e4 e5 Nf3 Nc6 Bc4 h6 a3 Nd4 Nxe5")).toMatch(/pawn/);
    // the knight on c6 is pinned down by nothing, the bishop is hit by a pawn
    expect(say("d4 d5 Nf3 Bg4 h3")).toMatch(/bishop/);
  });

  it("only welcomes a piece into the game once", () => {
    const start = "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Nbd2";
    expect(say(start)).toMatch(/in the game now/);
    expect(say(`${start} h6 Nf1 Be6 Ng3`)).not.toMatch(/in(to)? the game/);
  });

  it("notices a piece you moved out of danger", () => {
    expect(say("e4 a6 Bc4 b5 Bb3")).toBe(
      "Good. Your bishop was under attack there."
    );
  });

  it("sees a fork", () => {
    // Nc7+ hits the king on e8 and the rook on a8, and the queen has left d8.
    expect(say("e4 e5 Nc3 Qg5 Nd5 h6 Nxc7+")).toMatch(/A fork!.*king/);
  });

  it("doesn't call it a fork when you can just take the piece", () => {
    // the queen on d8 takes on c7
    expect(say("e4 e5 Nc3 a6 Nd5 h6 Nxc7+")).not.toMatch(/fork/i);
    // his own knight lands on c2 with check, and your queen takes it
    const mine = play("e4 Nc6 Nf3 Nd4 a3 Nxc2+");
    expect(aboutMyMove(mine, false)).not.toMatch(/fork/i);
  });

  it("says trade only when you can really be taken back", () => {
    expect(say("e4 d5 exd5")).toMatch(/trade/i); // Qxd5
    expect(say("d4 d5 c4 e6 Nc3 a6 cxd5")).toMatch(/trade/i);
    // the knight on c6 is pinned to the king, so nobody can take back on e5
    const pinned = "e4 e5 Nf3 Nc6 Bb5 d6 a3 a6 Nxe5";
    expect(say(pinned)).not.toMatch(/fork/i);
    expect(say("e4 d5 Nc3 Nf6 e5 Ne4 Nxe4 a6 h3 a5 d3")).not.toMatch(/trade/i);
    expect(say("e4 e5 Nf3 h6 Nxe5")).not.toMatch(/trade/i);
  });

  it("speaks as your opponent about a slip", () => {
    expect(
      say("e4 d6 Qg4", MoveClassification.Blunder, line(["c8g4"], -800), "d2d4")
    ).toMatch(/I can just take your queen with my bishop\.$/);
  });

  it("congratulates you on checkmate", () => {
    expect(say("e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#")).toMatch(/You got me/);
  });

  it("never talks about White or Black, or grades the move", () => {
    const game =
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4 Ne2 Ne8 f4 a5".split(
        " "
      );
    for (let n = 1; n <= game.length; n++)
      for (const c of [
        MoveClassification.Best,
        MoveClassification.Okay,
        MoveClassification.Inaccuracy,
      ]) {
        const text = say(game.slice(0, n).join(" "), c, line([]), "h2h4");
        expect(text).not.toMatch(/White|Black|inaccura|excellent/i);
        expect(text.length).toBeGreaterThan(5);
      }
  });
});

describe("what he adds after his own move", () => {
  it("points out what he's attacking", () => {
    expect(aboutMyMove(play("e4 a6 Bc4 b5"), false)).toMatch(/bishop on c4/);
  });

  it("says when he takes back, and when he checks", () => {
    expect(aboutMyMove(play("e4 d5 exd5 Qxd5"), false)).toMatch(/^I take back/);
    expect(aboutMyMove(play("e4 e5 a3 Qh4 a4 Qxf2+"), false)).toMatch(/Check!/);
  });

  it("owns up to a slip, and otherwise says why he moved", () => {
    expect(aboutMyMove(play("e4 f6 d4 g5"), true)).toMatch(
      /slipped|missed|sure/
    );
    expect(aboutMyMove(play("e4 e5"), false)).toMatch(/space in the center/);
    expect(aboutMyMove(play("e4 e5 Nf3 Nc6"), false)).toMatch(
      /looking after my pawn on e5|Opening|Defense/
    );
  });

  it("always has something to say, and never as White or Black", () => {
    const game =
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4 Ne2 Ne8 f4 a5".split(
        " "
      );
    for (let n = 1; n <= game.length; n++) {
      const text = aboutMyMove(play(game.slice(0, n).join(" ")), false);
      expect(text).toBeTruthy();
      expect(text).not.toMatch(/White|Black|undefined/);
    }
  });
});
