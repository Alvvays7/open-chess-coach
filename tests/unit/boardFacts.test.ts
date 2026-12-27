import { describe, expect, it } from "vitest";
import { Chess, Square } from "chess.js";
import { atRisk, newlyAttacked, playUci, safeFork } from "@/lib/boardFacts";

const risk = (fen: string, square: Square) =>
  atRisk(new Chess(fen, { skipValidation: true }), square);

describe("what a piece loses when it's taken", () => {
  it("is the whole piece when nobody protects it, and nothing when safe", () => {
    expect(risk("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "d5")).toBe(3);
    expect(risk("4k3/8/8/3n4/8/8/8/4K3 w - - 0 1", "d5")).toBe(0);
    // rook takes knight, pawn takes rook: nobody wants that
    expect(risk("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1", "d5")).toBe(0);
  });

  it("counts every attacker and protector", () => {
    // knight for knight, and then the rook picks up the pawn
    expect(risk("4k3/8/4p3/3n4/8/2N5/8/3RK3 w - - 0 1", "d5")).toBe(1);
    expect(risk("3rk3/8/8/3n4/2B5/2N5/8/4K3 w - - 0 1", "d5")).toBe(3);
    // a pawn wins a protected rook for itself
    expect(risk("4k3/8/2p5/3r4/4P3/8/8/4K3 w - - 0 1", "d5")).toBe(4);
  });

  it("knows a pinned piece can't take or protect", () => {
    // the rook on e2 is pinned to its king by the rook on e8
    expect(risk("4r1k1/8/8/8/8/8/n3R3/4K3 w - - 0 1", "a2")).toBe(0);
    // the pawn on d7 can't take back on c6: the rook on d1 would give check
    expect(risk("3k4/3p4/2n5/8/8/8/8/2RRK3 w - - 0 1", "c6")).toBe(3);
    expect(risk("3k4/3p4/2n5/8/8/8/8/2R1K3 w - - 0 1", "c6")).toBe(0);
  });

  it("knows the king can't take a protected piece", () => {
    expect(risk("8/8/8/8/8/5b2/4n3/3K3k w - - 0 1", "e2")).toBe(0);
    expect(risk("8/8/8/8/8/8/4n3/3K3k w - - 0 1", "e2")).toBe(3);
  });

  it("leaves the board as it was", () => {
    const board = new Chess("4k3/8/4p3/3n4/8/2N5/8/3RK3 w - - 0 1");
    const fen = board.fen();
    atRisk(board, "d5");
    expect(board.fen()).toBe(fen);
  });
});

describe("forks and attacks", () => {
  it("only counts a fork when the piece can't just be taken", () => {
    const fork = (fen: string, uci: string) => safeFork(playUci(fen, uci)!);
    const free = "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1";
    expect(fork(free, "d5c7").sort()).toEqual(["k", "r"]);
    expect(fork("r2qk3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7")).toEqual([]);
  });

  it("doesn't warn about a piece the attacker can't really take", () => {
    // Bg4 looks at the knight on f3, which two pieces protect
    const game = new Chess();
    ["e4", "d6", "Nf3", "Bg4"].forEach((m) => game.move(m));
    const last = game.history({ verbose: true }).at(-1)!;
    expect(newlyAttacked(last, "w")).toBeUndefined();
  });
});
