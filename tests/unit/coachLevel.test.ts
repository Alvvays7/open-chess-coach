import { describe, expect, it } from "vitest";
import { ROADMAP, stageForRating } from "@/data/roadmap";
import { formatLine } from "@/lib/commentary";
import {
  coachLevel,
  knownRating,
  levelForRating,
  saveLevelSetting,
} from "@/lib/coachLevel";
import { load } from "./fixtures";

describe("the roadmap", () => {
  it("runs without gaps from the first stage to 2200", () => {
    expect(ROADMAP.at(-1)?.to).toBe(2200);
    for (let i = 1; i < ROADMAP.length; i++)
      expect(ROADMAP[i].from).toBe(ROADMAP[i - 1].to);
  });

  it("puts a 2100 player in the expert stage", () => {
    expect(stageForRating(2100).id).toBe("expert");
    expect(stageForRating(1999).id).toBe("mastery");
  });
});

describe("the coach's level", () => {
  it("is advanced from 2000", () => {
    expect(levelForRating(1999)).toBe("club");
    expect(levelForRating(2000)).toBe("advanced");
    expect(levelForRating(undefined)).toBe("club");
  });

  it("uses the rating you typed on the Roadmap", () => {
    localStorage.setItem("roadmap-rating", "2150");
    expect(knownRating()).toBe(2150);
    expect(coachLevel()).toBe("advanced");
  });

  it("prefers this game's rating, and your choice in Settings over both", () => {
    localStorage.setItem("roadmap-rating", "2150");
    expect(coachLevel(1600)).toBe("club");
    saveLevelSetting("advanced");
    expect(coachLevel(1600)).toBe("advanced");
    saveLevelSetting("auto");
    expect(coachLevel(2300)).toBe("advanced");
  });
});

describe("advanced comments", () => {
  it("give the eval swing and the best line, without jokes", () => {
    const { commentAt, fens, gameEval } = load("trapMate");
    // 5. Nxf7, from Gus's (White's) side.
    const base = commentAt(9, "w");
    expect(base?.text).not.toMatch(/Eval|Best line/);

    const c = commentAt(9, "w", undefined, "advanced");
    expect(c?.text).toMatch(/^A (blunder|mistake)\./);
    expect(c?.text).toMatch(/Eval [+-]\d+\.\d\d → [+-]\d+\.\d\d\./);
    expect(c?.text).toContain(
      `Best line: ${formatLine(fens[8], gameEval.positions[8].lines[0].pv)}.`
    );
    expect(c?.meme).toBeUndefined();
  });

  it("write engine lines with move numbers", () => {
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(formatLine(start, ["e2e4", "e7e5", "g1f3"])).toBe(
      "1. e4 e5 2. Nf3"
    );
    const black = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    expect(formatLine(black, ["e7e5", "g1f3"])).toBe("1... e5 2. Nf3");
  });
});

describe("the roadmap goals", () => {
  const value = (stage: (typeof ROADMAP)[number], metric: string) =>
    stage.targets.find((t) => t.metric === metric)?.value;

  it("only get stricter from one stage to the next", () => {
    let blunders = Infinity;
    let accuracy = 0;
    for (const stage of ROADMAP) {
      const b = value(stage, "blundersPerGame");
      const a = value(stage, "accuracy");
      if (b !== undefined) {
        expect(b).toBeLessThanOrEqual(blunders);
        blunders = b;
      }
      if (a !== undefined) {
        expect(a).toBeGreaterThanOrEqual(accuracy);
        accuracy = a;
      }
    }
  });

  it("are within reach: no stage asks for fewer blunders than real 2200 players make", () => {
    for (const stage of ROADMAP)
      expect(value(stage, "blundersPerGame") ?? 1).toBeGreaterThanOrEqual(1);
  });
});
