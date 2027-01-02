import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { playUci } from "@/lib/boardFacts";
import { hintIdea } from "@/lib/coachHints";
import { getCommentary } from "@/lib/commentary";
import { stopWarning } from "@/lib/playCoach";
import { allowed } from "@/lib/reviewVoice";
import { MoveClassification } from "@/types/enums";

// Positions where the coach once said something that wasn't true.
type Case = {
  fen: string;
  move: string;
  best: string; // the engine's line before the move
  next: string; // and after it
  cp: [number, number];
  previous?: string; // position and move just before
  grade?: MoveClassification;
};
const line = (pv: string, cp: number) => ({
  pv: pv.split(" "),
  cp,
  depth: 16,
  multiPv: 1,
});
const input = (c: Case) => {
  const [before, move] = c.previous?.split(" > ") ?? [];
  return {
    fenBefore: c.fen,
    uci: c.move,
    classification: c.grade ?? MoveClassification.Mistake,
    linesBefore: [line(c.best, c.cp[0])],
    lineAfter: line(c.next, c.cp[1]),
    isStudent: true,
    previous: before ? playUci(before, move) : undefined,
  };
};
const comment = (c: Case, isStudent = true) =>
  getCommentary({ ...input(c), isStudent })?.text ?? "";

describe("the coach only says what's true about a mistake", () => {
  it("doesn't call a protected piece 'still in danger'", () => {
    // The bishop on c8 is protected by the rook: Nxc8 Rxc8 is a trade.
    const text = comment({
      fen: "2b2rk1/5ppp/1Nn5/1p1p4/7B/5P1P/5P1K/3RR3 b - - 0 31",
      move: "f7f6",
      best: "c8e6 b6d5 e6d5 d1d5 b5b4 d5d1",
      next: "b6c8 f8c8 d1d5 c6b4 d5b5 b4d3",
      cp: [288, 367],
    });
    expect(text).not.toMatch(/danger|can take it/);
    expect(text).toContain("two pawns");
  });

  it("says you missed taking back, not that you missed winning something", () => {
    // Black's knight just took a knight on f4.
    const c: Case = {
      fen: "r1bqkb1r/1pp3p1/p1n2p2/P6P/3pPp2/2PP1N2/1P5P/R1BQKB1R w KQkq - 0 14",
      previous:
        "r1bqkb1r/1pp3p1/p1n2p2/P3p2P/3pPN2/2PP1N2/1P5P/R1BQKB1R b KQkq - 0 13 > e5f4",
      move: "h2h3",
      best: "c1f4 c8g4 f1e2 d4c3 b2c3 d8e7",
      next: "d8d6 f3d4 c6d4 c3d4 d6d4 d1a4",
      cp: [-28, -126],
    };
    expect(comment(c)).toContain("It was better to take back with the bishop.");
    expect(comment(c, false)).toContain(
      "It was better for White to take back with the bishop."
    );
  });

  it("says when a queen goes for a knight, not just that you can take back", () => {
    // Ne2+ forks king and rook. Kh2 loses the rook and Qxe2 the queen for the
    // knight: lost either way, so Qxe2 still gets a good rating.
    const c: Case = {
      fen: "r5k1/1pp3p1/3p1p1p/4p3/2q5/7P/1P1QnPP1/2R3K1 w - - 1 27",
      move: "d2e2",
      best: "g1h2 e2c1 d2d1 c1e2 b2b4 c4f4 h2h1",
      next: "c4e2 h3h4 g8h7 h4h5 e5e4 c1f1 e2b2",
      cp: [-787, -838],
      grade: MoveClassification.Excellent,
    };
    expect(comment(c, false)).toContain(
      "White gives up the queen for your knight, but was losing anyway."
    );
    expect(comment(c)).toContain(
      "You give up your queen for a knight, but you were losing anyway."
    );
  });

  it("doesn't say a rook is given up when the line wins one back", () => {
    // Rxd5 cxd5 Qxd5 hits the rook on a8 as well.
    const text = comment(
      {
        fen: "r5k1/5pp1/2p4p/3n4/8/8/3R1PPP/3Q2K1 w - - 0 1",
        move: "d2d5",
        best: "d2d5 c6d5 d1d5 g8h7 d5a8",
        next: "c6d5 d1d5 g8h7 d5a8",
        cp: [500, 500],
        grade: MoveClassification.Best,
      },
      false
    );
    expect(text).not.toBe("");
    expect(text).not.toContain("gives up");
  });

  it("still says so when a piece really was there to be won", () => {
    const start = new Chess();
    "e4 e5 Nf3 Nc6 Bc4 Nd4".split(" ").forEach((m) => start.move(m));
    const text = comment({
      fen: start.fen(),
      move: "a2a3",
      best: "f3d4 d7d6 d4f3",
      next: "d4f3 d1f3",
      cp: [350, 20],
    });
    expect(text).toMatch(/knight on d4/);
    expect(text).not.toContain("take back");
  });

  it("never says a king is going to fall", () => {
    const text = comment({
      fen: "4k3/PPP5/8/8/8/8/5ppp/4K3 w - - 0 1",
      move: "e1f2",
      best: "e1d2 h2h1q c7c8q e8f7 c8f5 f7g7",
      next: "g2g1q f2e2 g1g2 e2e3 g2b7 a7a8n",
      cp: [149, -1100],
      grade: MoveClassification.Blunder,
    });
    expect(text).not.toMatch(/king on f2 is going to fall/);
    expect(text).toContain("a lot of material");
  });

  it("doesn't call it 'just before it becomes a queen' on a home square", () => {
    // Black takes a white pawn that never moved.
    const reply = playUci("4k3/8/8/8/r7/8/P7/4K2R b - - 0 1", "a4a2");
    const better = playUci("4k3/8/8/8/r7/8/P7/4K2R w - - 0 1", "e1d2")!;
    expect(
      String(allowed(reply, better, { name: "Black", your: "your" }))
    ).not.toContain("becomes a queen");
  });
});

describe("the coach only warns about what he can really do", () => {
  it("doesn't call a trade a threat", () => {
    // ...Qxd1 is answered by Kxd1 or Rxd1. The queen isn't lost.
    const warning = stopWarning(
      input({
        fen: "r1bqk2r/ppp1bp1p/4pp2/8/3B4/5N2/PPP2PPP/R2QKB1R w KQkq - 1 9",
        move: "d4a7",
        best: "d4c3 d8d1 a1d1 e6e5",
        next: "d8d1 e1d1 a8a7 f1b5",
        cp: [386, -52],
        grade: MoveClassification.Blunder,
      })
    );
    expect(warning?.text).toBeTruthy();
    expect(warning?.text).not.toContain("I can take your queen");
  });

  it("doesn't threaten a fork with a piece you can just take", () => {
    // hxg5 attacks queen and bishop, but the queen simply takes the pawn.
    const warning = stopWarning(
      input({
        fen: "r5k1/3n1p2/1pp2qpb/8/pP1P1P1P/P1Pb2P1/3N1K2/2RQ3R b - - 1 23",
        move: "g6g5",
        best: "a8e8 h1e1 e8e1 d1e1",
        next: "h4g5 f6f5 h1h6 a8e8",
        cp: [-188, 293],
        grade: MoveClassification.Blunder,
      })
    );
    expect(warning?.text).toBeTruthy();
    expect(warning?.text).not.toMatch(/attack two/);
  });

  it("doesn't hint at a fork that loses the piece", () => {
    // Ne6+ attacks king and rook, and the pawn takes the knight.
    const hint = hintIdea(
      new Chess("3r1k2/1p3p2/1P4n1/B4p2/3N4/1P2P2R/1KP5/3R4 w - - 3 32"),
      line("d4e6 f7e6 d1d8", 778)
    );
    expect(hint).toBeTruthy();
    expect(hint).not.toMatch(/attacks two/);
  });
});
