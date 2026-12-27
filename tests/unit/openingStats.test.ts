import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachError, CoachGameRecord } from "@/lib/coachHistory";
import { buildOpeningStats, openingsStep, resultsOf } from "@/lib/openingStats";
import { puzzlesFrom } from "@/lib/practice";
import { MoveClassification } from "@/types/enums";

const slip = (san = "Nxf7"): CoachError => ({
  ply: 9,
  label: `5. ${san}`,
  san,
  bestSan: "Bxf7+",
  fenBefore: "same/position w",
  color: "w",
  classification: MoveClassification.Blunder,
  phase: "opening",
  goodMoves: ["c4f7"],
  tags: ["opening"],
  winLoss: 30,
});

let n = 0;
const game = (
  opening: string,
  result: CoachGameRecord["result"],
  more: Partial<CoachGameRecord> = {}
): CoachGameRecord => ({
  id: `g${n++}`,
  savedAt: 0,
  white: "Gus",
  black: "Hal",
  student: "w",
  result,
  opening,
  accuracy: 70,
  opponentAccuracy: 80,
  movesCount: 40,
  blunders: 0,
  mistakes: 0,
  inaccuracies: 0,
  missedChances: 0,
  phaseLoss: { opening: 0, middlegame: 0, endgame: 0 },
  moments: [],
  errors: [],
  ...more,
});
const step = (records: CoachGameRecord[]) =>
  openingsStep(
    buildOpeningStats(records),
    puzzlesFrom(records),
    "Add your username."
  );

afterEach(() => vi.unstubAllGlobals());

const storage = (items: Record<string, string> = {}) =>
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => items[k] ?? null },
  });

describe("what the coach says about your openings", () => {
  it("asks for games first, and leaves the button to the box below", () => {
    storage();
    const { talk, action } = step([]);
    expect(talk.text).toContain("Add your username.");
    expect(action).toBeUndefined();
  });

  it("names your best and hardest opening in your own numbers", () => {
    storage();
    const { talk } = step([
      game("Italian Game: Two Knights", "win"),
      game("Italian Game", "win"),
      game("Sicilian Defense", "loss"),
      game("Sicilian Defense", "loss"),
      game("Sicilian Defense", "win"),
    ]);
    expect(talk.text).toBe(
      "You do best with the Italian Game as White: you won 2. It's hardest against the Sicilian Defense as White: you won 1, lost 2."
    );
  });

  it("draws no conclusions from openings played once or never finished", () => {
    storage();
    expect(step([game("Italian Game", "loss")]).talk.text).toContain(
      "too early"
    );
    const unfinished = [
      game("Italian Game", "unknown"),
      game("Italian Game", "unknown"),
    ];
    expect(step(unfinished).talk.text).toContain("too early");
    expect(resultsOf(buildOpeningStats(unfinished)[0])).toBe("2 games");
  });

  it("points out the slip you repeat, and counts only puzzles due now", () => {
    storage();
    const records = [
      game("Italian Game", "win", { errors: [slip()] }),
      game("Italian Game", "loss", { errors: [slip()] }),
    ];
    const { talk, action } = step(records);
    expect(talk.note).toBe(
      "In the Italian Game, you've played 5. Nxf7 twice. Bxf7+ is better."
    );
    expect(action).toEqual({
      label: "Practice my opening mistakes (2)",
      href: "/practice?focus=opening",
    });

    storage({
      "practice-srs": JSON.stringify({
        [`${records[0].id}:9`]: { box: 1, due: Date.now() + 3 * 86400000 },
      }),
    });
    expect(step(records).action?.label).toContain("(1)");
  });

  it("says when the puzzles come back once they're all done", () => {
    const record = game("Italian Game", "win", { errors: [slip()] });
    storage({
      "practice-srs": JSON.stringify({
        [`${record.id}:9`]: { box: 1, due: Date.now() + 3 * 86400000 },
      }),
    });
    const { talk, action } = step([record]);
    expect(talk.note).toContain("comes back in about 3 days");
    expect(action).toEqual({ label: "Review more games" });
  });
});
