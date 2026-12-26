import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { moveClassificationLabels } from "@/constants";
import { getCommentary, reviewGame } from "@/lib/commentary";
import { toDo } from "@/lib/boardFacts";
import { newNotes, NOD, sayer } from "@/lib/reviewVoice";
import { MoveClassification } from "@/types/enums";
import { PositionEval } from "@/types/eval";
import { FixtureName, load } from "./fixtures";

const GAMES: FixtureName[] = [
  "repetition",
  "trapMate",
  "trapResign",
  "winningButFlagged",
  "stalemate",
  "ruyLopez",
  "scholarsMate",
];

const talk = (name: FixtureName, student: "w" | "b") => {
  const { moves, gameEval } = load(name);
  const { positions } = gameEval;
  return reviewGame({ moves, positions, student }).map((c, i) => ({
    text: c?.text ?? "",
    label: moveClassificationLabels[positions[i + 1].moveClassification!],
  }));
};

describe.each(GAMES)("the coach's words through a whole game (%s)", (name) => {
  it.each(["w", "b"] as const)("sound like one chat, as %s", (student) => {
    const said = talk(name, student);
    const long = said.map((c) => c.text).filter((t) => t.split(" ").length > 3);
    // He may leave a quiet move alone, but not most of them.
    expect(said.filter((c) => !c.text).length).toBeLessThan(said.length / 4);
    // Words that say nothing about the position never pile up.
    const nods = said.flatMap((c, i) =>
      [...NOD.yours, ...NOD.theirs].includes(c.text) ? [i] : []
    );
    nods.forEach((ply, i) => i && expect(ply - nods[i - 1]).toBeGreaterThan(9));
    // Nor does the same remark about another square or piece.
    const shapes = said.map((c) =>
      c.text.replace(
        /\b([a-h][1-8]|pawn|knight|bishop|rook|queen|king|White|Black|one|two|three|four|five|\d+)s?\b/g,
        "_"
      )
    );
    shapes.forEach((text, i) => {
      if (text.split(" ").length > 3)
        expect(shapes.slice(Math.max(0, i - 10), i)).not.toContain(text);
    });
    expect(new Set(long).size).toBe(long.length);
    for (const { text, label } of said) {
      // The headline above the text already gives the rating.
      const rating = label.replace(/^(an?|the) /, "").replace(/ !!$/, "");
      expect(text.toLowerCase()).not.toContain(rating);
      // Plain words, no lines of moves like "Qg5 Bxf7+ Kd8".
      expect(text).not.toMatch(/([NBRQK][a-h1-8]?x?[a-h][1-8][+#]? ){2}/);
    }
  });

  it("read the same every time", () => {
    expect(talk(name, "w")).toEqual(talk(name, "w"));
  });
});

const line = (pv: string[], cp: number) => ({ pv, cp, depth: 18, multiPv: 1 });

// A short game with a rating for each move and the engine's best move and
// reply where they matter.
const chat = (
  sans: string,
  facts: Record<
    number,
    { cls: MoveClassification; cp: number; pv: string[]; best?: string[] }
  >,
  student: "w" | "b" = "w"
) => {
  const game = new Chess();
  for (const san of sans.split(" ")) game.move(san);
  const moves = game.history({ verbose: true });
  const positions: PositionEval[] = [undefined, ...moves].map((_, ply) => ({
    lines: [
      facts[ply]
        ? line(facts[ply].pv, facts[ply].cp)
        : line(facts[ply + 1]?.best ?? [moves[ply]?.lan ?? "a2a3"], 0),
    ],
    moveClassification: facts[ply]?.cls ?? MoveClassification.Excellent,
  }));
  return reviewGame({ moves, positions, student }).map((c) => c?.text);
};

describe("what the coach remembers", () => {
  it("notices when a hanging piece is taken", () => {
    const said = chat("e4 d6 Qg4 Bxg4", {
      3: { cls: MoveClassification.Blunder, cp: -800, pv: ["c8g4", "f2f3"] },
    });
    expect(said[2]).toMatch(/queen.*Black can|Black can.*queen/);
    expect(said[3]).toMatch(/queen/);
    expect(said[3]).not.toMatch(/thank you/i);
  });

  it("doesn't call a protected piece free", () => {
    // 4. Nd5 can be taken, but the pawn takes back.
    const said = chat("e4 e5 Nc3 Nf6 a3 Nc6 Nd5", {
      7: {
        cls: MoveClassification.Inaccuracy,
        cp: -30,
        pv: ["f6d5", "e4d5", "c6d4", "c2c3"],
        best: ["g1f3"],
      },
    });
    expect(said[6]).not.toMatch(/just take|isn't safe/);
  });

  it("mentions what was taken before a smaller threat", () => {
    // 5. Bxc6 takes a knight, and a better move went after a bishop.
    const said = chat(
      "e4 e5 Nf3 Nc6 Nc3 Bc5 Bb5 a6 Bxc6",
      {
        9: {
          cls: MoveClassification.Inaccuracy,
          cp: 0,
          pv: ["d7c6", "d2d3"],
          best: ["c3a4", "c5e7", "e1g1", "g8f6"],
        },
      },
      "b"
    );
    expect(said[8]).toMatch(/^White (takes|gets) your knight/);
    expect(said[8]).toMatch(/bishop on c5/); // and why the other was better
  });

  it("gives no false hope right before checkmate", () => {
    const lost = "2k5/5p1p/7P/7p/8/1pp5/5r2/1K6 w - - 0 25";
    const move = new Chess(lost).move("Kc1");
    const after = (score: { cp?: number; mate?: number }) =>
      reviewGame({
        moves: [move],
        positions: [
          { lines: [{ ...line(["b1c1"], -900), ...score }] },
          {
            lines: [{ ...line(["f2f1"], -900), ...score }],
            moveClassification: MoveClassification.Excellent,
          },
        ],
        student: "w",
      })[0]?.text;
    const hope = /turned around|hope|save this|as hard as you can/;
    expect(after({})).toMatch(hope);
    expect(after({ cp: undefined, mate: -1 })).not.toMatch(hope);
  });

  it("says so when there's no simple reason", () => {
    const said = chat("e4 e5 Nf3 Nc6 h3", {
      5: {
        cls: MoveClassification.Inaccuracy,
        cp: 0,
        pv: ["g8f6", "d2d3"],
        best: ["a2a3", "g8f6", "d2d3"],
      },
    });
    expect(said[4]).toMatch(/computer/);
    expect(said[4]).toMatch(/a3/);
  });

  it("talks about right idea, wrong piece", () => {
    const said = chat(
      "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6",
      {
        8: {
          cls: MoveClassification.Inaccuracy,
          cp: 60,
          pv: ["d2d4", "e5d4"],
          best: ["d7c6"],
        },
      },
      "b"
    );
    expect(said[7]).toMatch(/pawn/);
  });
});

describe("the coach's notebook", () => {
  it("never says a whole sentence twice, but may repeat a short word", () => {
    const notes = newNotes();
    const say = sayer(notes, 0);
    const later = sayer(notes, 20);
    expect(say(["Watch your knight on c3."])).toBeDefined();
    expect(later(["Watch your knight on c3."])).toBeUndefined();
    expect(say(["Check."])).toBe("Check.");
    expect(say(["Check."])).toBeUndefined(); // not again right away
    expect(later(["Check."])).toBe("Check.");
  });

  it("always has a reason for a mistake, the one he used longest ago", () => {
    const notes = newNotes();
    const reasons = ["Move the knight instead.", "I'd castle here."];
    const said = [0, 1, 2, 3].map((ply) => sayer(notes, ply, true)(reasons));
    expect(said.every(Boolean)).toBe(true);
    expect(said[2]).toBe(said[0]);
    expect(said[3]).toBe(said[1]);
  });

  it("hears that two sentences differ only in the piece", () => {
    const say = sayer(newNotes(), 0);
    say(["Watch your knight on c3."]);
    expect(say(["Watch your bishop on f1.", "White wants your bishop."])).toBe(
      "White wants your bishop."
    );
    expect(say(["Watch your rook on a1."], 1)).toBeUndefined();
  });

  it("puts moves in plain words", () => {
    const move = (fen: string, san: string) => new Chess(fen).move(san);
    const start = new Chess().fen();
    expect(toDo(move(start, "Nf3"))).toBe("move the knight to f3");
    expect(toDo(move(start, "e4"))).toBe("push the pawn to e4");
    expect(toDo(move("4k3/8/8/3p4/4P3/8/8/4K2R w K - 0 1", "exd5"))).toBe(
      "take the pawn on d5 with the pawn"
    );
    expect(toDo(move("4k3/8/8/3p4/4P3/8/8/4K2R w K - 0 1", "O-O"))).toBe(
      "castle"
    );
  });

  it("has something to say about a move off the game", () => {
    const c = getCommentary({
      fenBefore: new Chess().fen(),
      uci: "e2e4",
      classification: MoveClassification.Best,
      linesBefore: [line(["e2e4"], 30)],
      lineAfter: line(["e7e5"], 30),
      isStudent: true,
    });
    expect(c?.text).toMatch(/center/);
  });
});
