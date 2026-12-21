import { describe, expect, it } from "vitest";
import { getCommentary } from "@/lib/commentary";
import { load } from "./fixtures";

describe("the coach's comment on a move", () => {
  it("explains the repetition on the game's last move, with nothing to punish", () => {
    const { moves, commentAt } = load("repetition");
    const c = commentAt(moves.length, "w", "repetition");
    expect(c?.text).toMatch(/third time.*draw by repetition/);
    expect(c?.text).not.toMatch(/punish/);
  });

  it("invites you to punish the opponent's mistake mid-game", () => {
    const { commentAt } = load("trapMate");
    // 5. Nxf7 by White, seen from Black's side.
    expect(commentAt(9, "b")?.text).toMatch(/Your chance: can you punish it\?/);
  });

  it("never offers to punish the final move once the game is over", () => {
    const { moves, commentAt } = load("stalemate");
    const c = commentAt(moves.length, "b");
    expect(c?.text).toMatch(/Stalemate!/);
    expect(c?.text).not.toMatch(/punish/);
  });

  it("doesn't invite a punish when there's no reply (the game ended there)", () => {
    // 5. Nxf7 is a real mistake, but suppose the game stopped right after it
    // (e.g. a draw was agreed): the engine then has no line to play.
    const { fens, gameEval, moves } = load("trapMate");
    const ply = 9;
    const c = getCommentary({
      fenBefore: fens[ply - 1],
      uci: moves[ply - 1].from + moves[ply - 1].to,
      classification: gameEval.positions[ply].moveClassification,
      linesBefore: gameEval.positions[ply - 1].lines,
      lineAfter: { ...gameEval.positions[ply].lines[0], pv: [] },
      isStudent: false,
    });
    expect(c?.text).toBeTruthy();
    expect(c?.text).not.toMatch(/punish/);
  });

  it("calls a repeated knight move what it is, not opening theory", () => {
    const { commentAt } = load("repetition");
    expect(commentAt(5, "w")?.text).not.toMatch(/theory|book/i);
  });
});
