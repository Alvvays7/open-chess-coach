import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  buildLine,
  countFrom,
  summarizeLine,
} from "@/sections/analysis/panelBody/analysisTab/coachLine";

const play = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game.history({ verbose: true });
};
const START = new Chess().fen();
const uci = (moves: string) => play(moves).map((m) => m.lan);

describe("Show why: how far the line goes", () => {
  it("doesn't stop halfway through an exchange", () => {
    // the 8th move is a capture, and the 9th takes back
    const pv = uci("e4 e5 Nf3 Nc6 d4 a6 Be2 exd4 Nxd4 Nxd4 Qxd4 h6");
    expect(buildLine(START, pv).map((m) => m.san)).toEqual(
      "e4 e5 Nf3 Nc6 d4 a6 Be2 exd4 Nxd4 Nxd4 Qxd4".split(" ")
    );
  });

  it("still gives a single move when asked for one", () => {
    const [, , , ...rest] = play("e4 d5 a3 dxe4 Nc3 Nf6 Nxe4 Nxe4");
    const pv = rest.map((m) => m.lan);
    expect(buildLine(rest[0].before, pv, 1)).toHaveLength(1);
  });
});

describe("Show why: what it adds up to", () => {
  it("counts the mate from where the line stops", () => {
    // White mates in 5, and three of White's moves were just shown
    const line = play("e4 e5 Nf3 Nc6 Bc4");
    const said = summarizeLine(START, line, "w", "idea", { mate: 5 });
    expect(said).toBe("From here you have a forced checkmate in 2.");
    expect(summarizeLine(START, line, "b", "why", { mate: 5 })).toBe(
      "From here White has a forced checkmate in 2."
    );
    // Black's moves count when it's Black who mates
    expect(summarizeLine(START, line, "w", "why", { mate: -5 })).toBe(
      "From here Black has a forced checkmate in 3."
    );
  });

  it("doesn't call a lost position worth giving a pawn for", () => {
    const line = play("e4 d5 a3 dxe4");
    const best = (cp: number) =>
      summarizeLine(START, line, "w", "best", { cp });
    expect(best(-600)).toBe(
      "This still costs you a pawn, but the other moves are worse."
    );
    expect(best(80)).toBe(
      "You give up a pawn here, but the position is worth it."
    );
  });

  it("doesn't say nothing was taken after an even trade", () => {
    const line = play("e4 d5 exd5 Qxd5");
    expect(summarizeLine(START, line, "w", "idea", { cp: 150 })).toMatch(
      /^The material comes out even, but your position/
    );
    expect(summarizeLine(START, line, "b", "why", { cp: 150 })).toMatch(
      /^The material comes out even, but White's position/
    );
    const quiet = play("e4 e5");
    expect(summarizeLine(START, quiet, "w", "idea", { cp: 150 })).toMatch(
      /^No material changes hands/
    );
  });

  it("counts the capture the line is about", () => {
    // You took on d5, and the line starts with Black taking back.
    const game = play("e4 d5 exd5");
    const line = buildLine(game[2].after, ["d8d5"]);
    const from = countFrom(game, 3, line, "idea")!;
    expect(from).toBe(game[2].before);
    expect(summarizeLine(from, line, "w", "idea")).toMatch(/level/);
  });

  it("doesn't call taking back a win", () => {
    const game = play("e4 d5 exd5");
    const line = buildLine(game[2].after, ["d8d5"]);
    const from = countFrom(game, 3, line, "best")!;
    expect(from).toBe(game[2].before);
    expect(summarizeLine(from, line, "b", "best")).toMatch(/level/);
  });
});
