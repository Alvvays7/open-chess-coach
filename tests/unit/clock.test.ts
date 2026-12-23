import { describe, expect, it } from "vitest";
import {
  gameTime,
  moveTimes,
  parseClocks,
  parseTimeControl,
  speedOf,
  summarizeTime,
  TimeSummary,
  timeFindings,
} from "@/lib/clock";
import type { CoachGameRecord } from "@/lib/coachHistory";
import { MoveClassification } from "@/types/enums";

const clk = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = (s % 60).toFixed(1).padStart(4, "0");
  return `{[%clk ${h}:${String(m).padStart(2, "0")}:${sec}]}`;
};

// A 10+0 game of 10 moves each. White thinks 20 s a move; Black 30 s,
// except move 6 (ply 12), played in 1 s.
const SAN =
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O h3 h6 Re1 a6 a4 Ba7 Nbd2 Re8".split(
    " "
  );
const pgnFor = (spent: (ply: number) => number, termination = "") => {
  const left = { w: 600, b: 600 };
  const parts: string[] = [];
  SAN.forEach((san, i) => {
    const c = i % 2 ? "b" : "w";
    left[c] -= i < 2 ? 0 : spent(i + 1);
    parts.push(`${i % 2 ? "" : `${i / 2 + 1}. `}${san} ${clk(left[c])}`);
  });
  return `[White "Gus"]\n[Black "Hal"]\n[Result "1-0"]\n[TimeControl "600"]\n${
    termination ? `[Termination "${termination}"]\n` : ""
  }\n${parts.join(" ")} 1-0`;
};

const record = (
  pgn: string,
  over: Partial<CoachGameRecord> = {}
): CoachGameRecord => ({
  id: "x",
  savedAt: 0,
  white: "Gus",
  black: "Hal",
  student: "b",
  result: "loss",
  timeControl: "600",
  accuracy: 70,
  opponentAccuracy: 80,
  movesCount: SAN.length,
  blunders: 1,
  mistakes: 0,
  inaccuracies: 0,
  missedChances: 0,
  phaseLoss: { opening: 0, middlegame: 0, endgame: 0 },
  moments: [],
  errors: [
    {
      ply: 12,
      label: "6... O-O",
      san: "O-O",
      fenBefore: "",
      color: "b",
      classification: MoveClassification.Blunder,
      phase: "opening",
      goodMoves: [],
      tags: [],
      winLoss: 30,
    },
  ],
  pgn,
  ...over,
});

const usual = (ply: number) => (ply % 2 ? 20 : ply === 12 ? 1 : 30);

describe("reading the clock", () => {
  it("reads time controls, and skips daily games", () => {
    expect(parseTimeControl("900+10")).toEqual({ base: 900, inc: 10 });
    expect(parseTimeControl("180")).toEqual({ base: 180, inc: 0 });
    expect(parseTimeControl("1/86400")).toBeUndefined();
    expect(parseTimeControl("-")).toBeUndefined();
    expect(parseTimeControl(undefined)).toBeUndefined();
  });

  it("reads Chess.com and Lichess clock comments", () => {
    expect(
      parseClocks("1. e4 {[%clk 0:14:58.9]} 1... e5 {[%clk 0:15:00]} *", 2)
    ).toEqual([898.9, 900]);
    expect(
      parseClocks(
        "1. e4 { [%eval 0.2] [%clk 0:03:00] } e5 { [%clk 0:02:59] }",
        2
      )
    ).toEqual([180, 179]);
  });

  it("gives nothing when some moves have no time", () => {
    expect(
      parseClocks("1. e4 {[%clk 0:05:00]} e5 2. Nf3 *", 3)
    ).toBeUndefined();
    expect(parseClocks("1. e4 e5 *", 2)).toBeUndefined();
  });

  it("counts the increment and leaves out each side's first move", () => {
    // 3+2: White's second move took 5 s, so the clock goes 180 → 177.
    const t = moveTimes([180, 180, 177, 170], { base: 180, inc: 2 }, "w");
    expect(t).toEqual([{ ply: 3, spent: 5, before: 180 }]);
    expect(moveTimes([180, 180, 177, 170], { base: 180, inc: 2 }, "b")).toEqual(
      [{ ply: 4, spent: 12, before: 180 }]
    );
  });
});

describe("one game's clock", () => {
  it("knows a blunder was played quickly", () => {
    const g = gameTime(record(pgnFor(usual)))!;
    expect(g.moves).toBe(9);
    expect(g.usual).toBe(30);
    expect(g.errors).toEqual([
      expect.objectContaining({ ply: 12, spent: 1, fast: true, low: false }),
    ]);
  });

  it("knows a blunder came in time trouble", () => {
    // Black burns 4½ minutes on each of moves 3 and 4, and has 40 s left
    // for move 6.
    const slow = (ply: number) =>
      ply % 2
        ? 20
        : ply === 6 || ply === 8
          ? 270
          : ply === 12
            ? 1
            : ply > 12
              ? 5
              : 10;
    const g = gameTime(record(pgnFor(slow)))!;
    expect(g.errors[0]).toMatchObject({ ply: 12, low: true });
  });

  it("knows a mistake came after a long think", () => {
    // Usual time 30 s; 100 s on move 6 is over a minute and 3× the usual.
    const g = gameTime(
      record(pgnFor((ply) => (ply % 2 ? 20 : ply === 12 ? 100 : 30)))
    )!;
    expect(g.longLine).toBe(90);
    expect(g.errors[0]).toMatchObject({ spent: 100, long: true, fast: false });
    // 70 s is over a minute, but not 3× the usual 30 s.
    const h = gameTime(
      record(pgnFor((ply) => (ply % 2 ? 20 : ply === 12 ? 70 : 30)))
    )!;
    expect(h.errors[0].long).toBe(false);
  });

  it("knows a loss on time", () => {
    const g = gameTime(record(pgnFor(usual, "Gus won on time")))!;
    expect(g.lostOnTime).toBe(true);
  });

  it("has nothing for a pasted game without times", () => {
    expect(gameTime(record("1. e4 e5 *", { movesCount: 2 }))).toBeUndefined();
  });
});

describe("what the clock says", () => {
  const base: TimeSummary = {
    speed: "rapid",
    games: 5,
    moves: 150,
    errors: 6,
    fastMoves: 20,
    fastErrors: 0,
    lowErrors: 0,
    longErrors: 0,
    losses: 3,
    lostOnTime: 0,
    lostWithTimeLeft: 0,
  };

  it("says nothing from fewer than 3 games", () => {
    expect(timeFindings({ ...base, games: 2, lostOnTime: 2 })).toEqual([]);
  });

  it("finds rushing", () => {
    const f = timeFindings({ ...base, fastErrors: 4 });
    expect(f.map((x) => x.kind)).toEqual(["rushed"]);
    expect(f[0].text).toMatch(
      /^4 of your 6 mistakes came on moves you played quickly/
    );
  });

  it("doesn't call it rushing when quick moves go wrong no more often", () => {
    // 3 of 6 errors on quick moves, but most moves were quick.
    expect(
      timeFindings({ ...base, fastErrors: 3, fastMoves: 100 }).map(
        (x) => x.kind
      )
    ).toEqual(["fine"]);
  });

  it("finds mistakes after long thinks", () => {
    const f = timeFindings({ ...base, longErrors: 3 });
    expect(f.map((x) => x.kind)).toEqual(["long-thinks"]);
    expect(f[0].text).toMatch(
      /^3 of your 6 mistakes came after you'd thought for over a minute, so speed isn't the problem there\./
    );
    expect(
      timeFindings({ ...base, speed: "blitz", longErrors: 3 })[0].text
    ).toMatch(/over 15 seconds/);
  });

  it("needs more than a couple of long-think mistakes", () => {
    expect(timeFindings({ ...base, longErrors: 2 }).map((x) => x.kind)).toEqual(
      ["fine"]
    );
    expect(
      timeFindings({ ...base, errors: 20, longErrors: 5 }).map((x) => x.kind)
    ).toEqual(["fine"]);
  });

  it("never in bullet", () => {
    expect(
      timeFindings({ ...base, speed: "bullet", longErrors: 4 }).map(
        (x) => x.kind
      )
    ).toEqual(["fine"]);
  });

  it("puts losses on time first", () => {
    const f = timeFindings({ ...base, lostOnTime: 2, lowErrors: 4 });
    expect(f.map((x) => x.kind)).toEqual(["flagged", "low-time"]);
  });

  it("finds unused time in losses", () => {
    const f = timeFindings({ ...base, lostWithTimeLeft: 2 });
    expect(f[0].text).toMatch(/In 2 of your 3 losses you still had over half/);
  });

  it("adds up the games", () => {
    const quick = record(pgnFor(usual));
    const s = summarizeTime([
      quick,
      quick,
      record("1. e4 e5 *", { movesCount: 2 }),
    ]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({
      speed: "rapid",
      games: 2,
      errors: 2,
      fastErrors: 2,
      losses: 2,
      lostWithTimeLeft: 2,
    });
  });

  it("keeps bullet apart from rapid", () => {
    const rapid = record(pgnFor(usual));
    const bullet = record(pgnFor(usual).replace('"600"', '"60"'), {
      timeControl: "60",
    });
    expect(
      summarizeTime([rapid, bullet, bullet]).map((x) => [x.speed, x.games])
    ).toEqual([
      ["bullet", 2],
      ["rapid", 1],
    ]);
  });

  it("knows the speeds the sites use", () => {
    expect(speedOf({ base: 60, inc: 0 })).toBe("bullet");
    expect(speedOf({ base: 180, inc: 2 })).toBe("blitz");
    expect(speedOf({ base: 600, inc: 0 })).toBe("rapid");
    expect(speedOf({ base: 900, inc: 10 })).toBe("rapid");
  });

  it("doesn't tell a bullet player to slow down", () => {
    const f = timeFindings({
      ...base,
      speed: "bullet",
      fastErrors: 4,
      lostWithTimeLeft: 2,
    });
    expect(f.map((x) => x.kind)).toEqual(["fine"]);
  });

  it("says a few seconds, not a minute, in blitz", () => {
    const f = timeFindings({ ...base, speed: "blitz", lostWithTimeLeft: 2 });
    expect(f[0].text).toMatch(/take a few extra seconds/);
  });
});

describe("the shortest games", () => {
  it("don't count most of a 15-second game as time trouble", () => {
    const left = { w: 15, b: 15 };
    const parts = SAN.map((san, i) => {
      const c = i % 2 ? "b" : "w";
      left[c] -= i < 2 ? 0 : 0.5;
      return `${i % 2 ? "" : `${i / 2 + 1}. `}${san} ${clk(left[c])}`;
    });
    const pgn = `[TimeControl "15+0"]\n\n${parts.join(" ")} 1-0`;
    const g = gameTime(record(pgn, { timeControl: "15+0" }))!;
    expect(g.lowLine).toBe(3);
    expect(g.lowMoves).toBe(0);
    // A normal blitz game keeps the 10-second line.
    expect(gameTime(record(pgnFor(usual)))!.lowLine).toBe(60);
  });
});
