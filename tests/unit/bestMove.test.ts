import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { bestMoveReason } from "@/lib/commentary";
import { summarizeLine } from "@/sections/analysis/panelBody/analysisTab/coachLine";
import { MoveClassification } from "@/types/enums";

// An engine line, as the search would report it.
const line = (pv: string, cp = 0, mate?: number) => ({
  pv: pv.split(" "),
  cp,
  mate,
  depth: 10,
  multiPv: 1,
});

const play = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game.history({ verbose: true });
};

// The position after `moves`, and the engine's lines from it.
const why = (
  moves: string,
  pv: string,
  extra: Partial<Parameters<typeof bestMoveReason>[0]> = {}
) => {
  const earlier = moves ? play(moves) : [];
  return bestMoveReason({
    fenBefore: earlier.at(-1)?.after ?? new Chess().fen(),
    lines: [line(pv)],
    isStudent: true,
    earlier,
    ...extra,
  });
};
const from = (fenBefore: string, pv: string, mate?: number) =>
  bestMoveReason({
    fenBefore,
    lines: [line(pv, 0, mate)],
    isStudent: true,
  });

const PLAIN = "There's no one big reason here. Watch where it leads.";

describe("why the best move is best", () => {
  it("names a mate", () => {
    expect(why("f3 e5 g4", "d8h4")).toBe("It's checkmate.");
    const fen = "6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1";
    expect(from(fen, "a2a7 g8f8 b1b8", 2)).toBe("It forces checkmate in 2.");
  });

  it("names the only legal move", () => {
    expect(from("7k/8/8/8/8/8/6q1/7K w - - 0 1", "h1g2")).toBe(
      "It's the only legal move."
    );
  });

  it("names what a capture wins", () => {
    expect(why("e4 e5 Nf3 Qg5", "f3g5 b8c6")).toBe("It wins the queen.");
  });

  it("doesn't call taking back a win", () => {
    expect(why("e4 e5 Nf3 Nc6 d4 exd4", "f3d4 g8f6")).toBe(
      "It takes back the pawn."
    );
  });

  it("names what a threat ends up winning", () => {
    const fen = "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1";
    expect(from(fen, "b5c7 e8d7 c7a8 d7c6")).toMatch(/ends up winning a rook/);
    // with no line to count, the fork itself is the reason
    expect(from(fen, "b5c7")).toMatch(/rook/);
  });

  it("says what the game's mistake would have lost", () => {
    const said = why("e4 e5 Nf3", "b8c6 f1c4", {
      played: {
        uci: "d8g5",
        classification: MoveClassification.Blunder,
        lineAfter: line("f3g5 b8c6", 900),
      },
    });
    expect(said).toBe("Unlike Qg5, it doesn't lose the queen.");
  });

  it("doesn't invent a reason for a quiet move", () => {
    expect(why("", "a2a3 a7a6")).toBe(PLAIN);
    expect(
      why("", "a2a3", {
        lines: [line("a2a3"), line("h2h3", -500)],
      })
    ).toBe("Every other move is clearly worse.");
    expect(why("", "a1a8")).toBe(PLAIN);
  });
});

describe("the other side's best line", () => {
  it("is counted from your side", () => {
    const moves = play("e4 e5 Nf3 Qg5 d3 Qxg2 Bxg2").slice(5);
    const taken = moves.slice(0, 1);
    expect(summarizeLine(taken[0].before, taken, "w", "best")).toBe(
      "In the end this costs you a pawn."
    );
    expect(summarizeLine(taken[0].before, taken, "b", "best")).toBe(
      "In the end you win a pawn this way."
    );
  });

  it("says when you're still ahead after it", () => {
    // their best try still gives up a queen for a pawn
    const moves = play("e4 e5 Nf3 Qg5 g3 Qxg3 hxg3").slice(5);
    expect(summarizeLine(moves[0].before, moves, "w", "best")).toMatch(
      /^You still come out .+ ahead\.$/
    );
  });
});
