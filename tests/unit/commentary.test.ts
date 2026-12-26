import { describe, expect, it } from "vitest";
import { getCommentary } from "@/lib/commentary";
import { MoveClassification } from "@/types/enums";
import { load } from "./fixtures";

// The ways he hands you a chance after an opponent's error.
const INVITES =
  /What would you play now\?|Can you see how to use it\?|This is a chance\.|Your chance!|your moment\./;

describe("the coach's comment on a move", () => {
  it("explains the repetition on the game's last move, with nothing to punish", () => {
    const { moves, commentAt } = load("repetition");
    const c = commentAt(moves.length, "w", "repetition");
    expect(c?.text).toMatch(/third time.*draw by repetition/);
    expect(c?.text).not.toMatch(INVITES);
  });

  it("invites you to punish the opponent's mistake mid-game", () => {
    const { commentAt } = load("trapMate");
    // 5. Nxf7 by White, seen from Black's side.
    expect(commentAt(9, "b")?.text).toMatch(INVITES);
  });

  it("never offers to punish the final move once the game is over", () => {
    const { moves, commentAt } = load("stalemate");
    const c = commentAt(moves.length, "b");
    expect(c?.text).toMatch(/Stalemate!/);
    expect(c?.text).not.toMatch(INVITES);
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
    expect(c?.text).not.toMatch(INVITES);
  });

  it("calls a repeated knight move what it is, not opening theory", () => {
    const { commentAt } = load("repetition");
    expect(commentAt(5, "w")?.text).not.toMatch(/theory|book/i);
  });

  // From a real game: 16. Ba3 attacks the rook on f8, and after 16... Nxc4
  // 17. Nxc4 the knight also attacks the bishop on a5. No move saves both.
  const AFTER_NXC4 =
    "r2q1rk1/ppp2pp1/5n1p/bP5b/2N5/B1PP1N1P/P4PP1/2RQ1RK1 b - - 0 17";
  const re8 = (earlierError?: string) =>
    getCommentary({
      fenBefore: AFTER_NXC4,
      uci: "f8e8",
      classification: MoveClassification.Inaccuracy,
      // The best try still drops a pawn: ...c5 bxc6 (en passant) Bc7.
      linesBefore: [
        { pv: ["c7c5", "b5c6", "a5c7"], cp: 145, depth: 18, multiPv: 1 },
      ],
      lineAfter: { pv: ["c4a5", "b7b6"], cp: 212, depth: 18, multiPv: 1 },
      isStudent: false,
      earlierError,
    });

  it("says when nothing could save the piece, and names the real mistake", () => {
    const text = re8("16... Nxc4")?.text;
    expect(text).toMatch(
      /bishop on a5 is still in danger\. You can take it with your knight\./
    );
    expect(text).toMatch(
      /Nothing saves everything here\. Even the best move loses a pawn, but that's less than this\./
    );
    expect(text).toMatch(
      /The real trouble started a move earlier, with 16\.\.\. Nxc4\./
    );
  });

  it("leaves out the earlier move when it wasn't a big error", () => {
    const text = re8(undefined)?.text;
    expect(text).toMatch(/Nothing saves everything here/);
    expect(text).not.toMatch(/real trouble/);
  });

  it("says nothing of the kind when the best move saves everything", () => {
    const c = getCommentary({
      fenBefore: AFTER_NXC4,
      uci: "f8e8",
      classification: MoveClassification.Mistake,
      // A best line that loses nothing: ...Bb6 and a quiet reply.
      linesBefore: [{ pv: ["a5b6", "d1b3"], cp: 60, depth: 18, multiPv: 1 }],
      lineAfter: { pv: ["c4a5", "b7b6"], cp: 212, depth: 18, multiPv: 1 },
      isStudent: false,
      earlierError: "16... Nxc4",
    });
    expect(c?.text).toMatch(
      /bishop on a5 was in danger, and it still is|forgot about the bishop on a5/
    );
    expect(c?.text).not.toMatch(/Nothing saves everything|real trouble/);
  });
});
