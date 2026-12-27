import { describe, expect, it } from "vitest";
import { Chess, Move } from "chess.js";
import { CoachError } from "@/lib/coachHistory";
import { Puzzle } from "@/lib/practice";
import { practiceVoice, waitFor } from "@/lib/practiceVoice";
import { newNotes } from "@/lib/reviewVoice";

const after = (moves: string) => {
  const game = new Chess();
  moves.split(" ").forEach((m) => game.move(m));
  return game;
};
const puzzle = (
  moves: string,
  san: string,
  best: string,
  over: Partial<CoachError & { live: boolean }> = {}
) => {
  const game = after(moves);
  const { live, ...error } = over;
  return {
    id: "g:1",
    recordId: "g",
    opponent: "Hal",
    live,
    pgn: game.pgn(),
    error: {
      ply: game.history().length + 1,
      label: san,
      san,
      fenBefore: game.fen(),
      color: game.turn(),
      phase: "opening",
      goodMoves: [best],
      tags: [],
      winLoss: 30,
      ...error,
    },
  } as unknown as Puzzle;
};
const say = (p: Puzzle, turn = 0) => practiceVoice(p, newNotes(), turn);
const play = (p: Puzzle, san: string): Move =>
  new Chess(p.error.fenBefore).move(san);

// 3...Nf6 lets White mate on f7; 3...g6 stops it.
const MATE = puzzle("e4 e5 Bc4 Nc6 Qh5", "Nf6", "g7g6");
const TAKE = puzzle("e4 e5 Nf3 h6", "a3", "f3e5");

describe("the coach in Practice", () => {
  it("asks about your move in words, never naming a better one", () => {
    for (let turn = 0; turn < 8; turn++) {
      const text = say(TAKE, turn).ask();
      expect(text.toLowerCase()).toContain("pushed the pawn to a3");
      expect(text).not.toContain("e5");
    }
    expect(say({ ...TAKE, live: true } as Puzzle).ask()).toContain("me");
  });

  it("hints at the real problem first, then the piece", () => {
    const coach = say(MATE);
    expect(coach.hint(1)).toContain("White can checkmate you on f7");
    expect(coach.hint(2)).toBe("Look at your pawn on g7.");
    expect(say(TAKE).hint(1)).not.toMatch(/[a-h][1-8]/);
  });

  it("says why the move works", () => {
    const coach = say(MATE);
    expect(coach.solved(play(MATE, "g6"), false)).toContain(
      "Now White can't checkmate you on f7."
    );
    expect(say(MATE).shown()).toContain("g6");
    expect(say(TAKE).solved(play(TAKE, "Nxe5"), false)).toMatch(/pawn/);
  });

  it("claims a mate is stopped only when it is", () => {
    // a6 is called good here, but Qxf7# is still there.
    const p = puzzle("e4 e5 Bc4 Nc6 Qh5", "Nf6", "a7a6");
    expect(say(p).solved(play(p, "a6"), false)).not.toContain("can't");
    expect(say(p).hint(1)).not.toContain("checkmate");
  });

  it("knows the move from the game, and shows what a wrong try allows", () => {
    const again = say(MATE).wrong(play(MATE, "Nf6"));
    expect(again).toContain("game");
    expect(again).toContain("White can checkmate you on f7");
    const tried = play(MATE, "a6");
    const reply = new Chess(tried.after).move("Qxf7#");
    expect(say(MATE).wrong(tried, reply)).toContain("checkmate you on f7");
    expect(say(TAKE).wrong(play(TAKE, "h3"))).not.toContain("can ");
  });

  it("keeps a pawn move's small letter at the start", () => {
    const p = puzzle("e4 d5", "a3", "e4d5");
    for (let turn = 0; turn < 7; turn++)
      expect(say(p, turn).solved(play(p, "exd5"), false)).not.toContain("Exd5");
  });

  it("credits a good move that isn't the first choice", () => {
    expect(say(TAKE).solved(play(TAKE, "Nc3"), false)).toContain(
      "I had Nxe5 in mind"
    );
  });

  it("doesn't open two puzzles in a row the same way", () => {
    const notes = newNotes();
    let last: string[] = [];
    for (let turn = 0; turn < 20; turn++) {
      const coach = practiceVoice(TAKE, notes, turn);
      const lines = [coach.ask(), coach.solved(play(TAKE, "Nxe5"), false)];
      lines.forEach((line, i) => expect(line).not.toBe(last[i]));
      last = lines;
    }
  });

  it("only calls it a trade when the piece can be taken back", () => {
    const said = (p: Puzzle, san: string) =>
      Array.from({ length: 6 }, (_, i) => say(p, i).solved(play(p, san), false))
        .map(String)
        .join(" ");
    // 2. exd5 Qxd5 takes back.
    const trade = puzzle("e4 d5", "a3", "e4d5");
    expect(said(trade, "exd5")).toMatch(/trades pawns/);
    // The bishop is pinned to its king, so it can't take back on d5.
    const pinned = puzzle("e4 d5", "a3", "e4d5", {
      fenBefore: "4k3/8/4b3/3p4/4P3/8/8/4RK2 w - - 0 1",
    });
    expect(said(pinned, "exd5")).not.toMatch(/trades/);
  });

  it("says the wait the way a person would", () => {
    expect(waitFor(20_000)).toBe("about 1 minute");
    expect(waitFor(10 * 60_000)).toBe("about 10 minutes");
    expect(waitFor(24 * 3600_000)).toBe("about 24 hours");
    expect(waitFor(3 * 24 * 3600_000)).toBe("about 3 days");
  });

  it("only calls a piece new the first time it comes out", () => {
    const why = (moves: string) => {
      const p = puzzle(moves, "h3", "g1f3");
      return say(p).solved(play(p, "Nf3"), false);
    };
    expect(why("a3 a6")).toContain("new piece");
    expect(why("Nf3 a6 Ng1 h6")).not.toContain("new piece");
  });
});
