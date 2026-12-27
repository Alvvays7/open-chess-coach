import { describe, expect, it } from "vitest";
import { load, FixtureName } from "./fixtures";
import { Chess } from "chess.js";
import { reviewGame } from "@/lib/commentary";
import { MoveClassification } from "@/types/enums";

// Everything the coach says about a line of good moves.
const talk = (fen: string, moves: string[]) => {
  const game = new Chess(fen);
  moves.forEach((m) => game.move(m));
  const cp = { cp: 900, depth: 16, multiPv: 1 };
  const positions = [...Array(moves.length + 1)].map((_, i) => ({
    lines: [{ pv: ["a1a2"], ...cp }],
    moveClassification: i ? MoveClassification.Excellent : undefined,
  }));
  return reviewGame({
    moves: game.history({ verbose: true }),
    positions,
    student: "w",
  })
    .map((c) => c?.text ?? "")
    .join(" ");
};
const ALONE = /can't checkmate alone|working together|work together/;

describe("what the coach says in a won endgame", () => {
  const moves = "Kd4 Kg7 Ke4 Kf7 Kd5 Ke7 Ke5 Kf7 Kd6 Kf6 Kd5 Kf7".split(" ");

  it("says a lone rook needs its king", () => {
    expect(talk("8/5k2/8/8/8/3K4/8/R7 w - - 0 60", moves)).toMatch(ALONE);
  });

  it("doesn't say so with more pieces on the board", () => {
    expect(talk("8/5k2/8/8/8/3K4/8/RB6 w - - 0 60", moves)).not.toMatch(ALONE);
  });
});

describe("queens", () => {
  it.each(["repetition", "ruyLopez", "trapResign"] as FixtureName[])(
    "are only gone when there are none (%s)",
    (name) => {
      const { moves, commentAt } = load(name);
      moves.forEach((m, i) => {
        const text = commentAt(i + 1, "w")?.text ?? "";
        if (/queens are gone|No more queens/.test(text))
          expect(m.after.split(" ")[0]).not.toMatch(/q/i);
      });
    }
  );

  it("aren't called gone while one is left", () => {
    // Qxe4 trades one pair, and White's extra queen stays.
    const said = talk("5k2/1P6/4Q3/8/1K2q3/8/8/3Q4 w - - 0 13", ["Qxe4"]);
    expect(said).not.toMatch(/queens are gone|No more queens/);
  });
});
