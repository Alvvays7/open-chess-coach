import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachError, CoachGameRecord, computeStats } from "@/lib/coachHistory";
import { nextStep } from "@/lib/nextStep";
import { focusOn, Puzzle } from "@/lib/practice";
import { MoveClassification } from "@/types/enums";

const err = (ply: number, tags: string[], depth = 1): CoachError => ({
  ply,
  label: `${Math.ceil(ply / 2)}. x`,
  san: "x",
  fenBefore: "",
  color: "w",
  classification: MoveClassification.Blunder,
  phase: ply < 20 ? "opening" : "middlegame",
  goodMoves: ["a2a3"],
  tags,
  winLoss: 30,
  depth,
});
const game = (id: string, errors: CoachError[] = []): CoachGameRecord => ({
  id,
  savedAt: 0,
  white: "Gus",
  black: "Hal",
  student: "w",
  result: "loss",
  accuracy: 70,
  opponentAccuracy: 80,
  movesCount: 40,
  blunders: errors.length,
  mistakes: 0,
  inaccuracies: 0,
  missedChances: 0,
  phaseLoss: { opening: 0, middlegame: errors.length * 30, endgame: 0 },
  moments: [],
  errors,
});
const games = (n: number, errors: (i: number) => CoachError[] = () => []) =>
  Array.from({ length: n }, (_, i) => game(`g${i}`, errors(i)));
const puzzlesOf = (records: CoachGameRecord[]): Puzzle[] =>
  records.flatMap((r) =>
    (r.errors ?? []).map((error) => ({
      id: `${r.id}:${error.ply}`,
      recordId: r.id,
      opponent: "Hal",
      error,
    }))
  );
const step = (records: CoachGameRecord[], puzzles = puzzlesOf(records)) =>
  nextStep(records, computeStats(records), puzzles, "Add your username.");
// Every one of these puzzles was solved and comes back in 3 days.
const solved = (ids: string[]) =>
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) =>
        key === "practice-srs"
          ? JSON.stringify(
              Object.fromEntries(
                ids.map((id) => [id, { box: 1, due: Date.now() + 3 * 864e5 }])
              )
            )
          : null,
    },
  });
afterEach(() => vi.unstubAllGlobals());

describe("the one thing to work on now", () => {
  it("says hello and points at the box below when there are no games", () => {
    const { talk, action } = step([]);
    expect(talk.text).toBe("Hi! I'm your coach. Add your username.");
    expect(action).toBeUndefined();
  });

  it("doesn't diagnose one or two games", () => {
    const { talk, action } = step(games(2, () => [err(21, ["hung-piece"])]));
    expect(talk.text).toBe(
      "Here's a first look: 70% accuracy and 2 blunders in 2 games."
    );
    expect(talk.note).toContain("Review 1 more");
    expect(action).toEqual({ label: "Review more games" });
  });

  it("names the most repeated mistake and starts just those puzzles", () => {
    const { talk, action } = step(
      games(20, (i) =>
        i < 8
          ? [err(21, ["hung-piece"])]
          : i < 10
            ? [err(23, ["missed-fork"])]
            : []
      )
    );
    expect(talk.text).toBe(
      "Let's stop giving pieces away. You left one hanging 8 times, in 8 of your 20 games."
    );
    expect(talk.note).not.toContain("not sure");
    expect(action).toEqual({
      label: "Practice these (8)",
      href: "/practice?focus=hung-piece",
    });
  });

  it("says it isn't sure yet from 3 or 4 games", () => {
    const { talk } = step(games(3, () => [err(21, ["hung-piece"])]));
    expect(talk.text).toContain(
      "3 times, at least once in each of your 3 games."
    );
    expect(talk.note).toContain("only 3 games, so I'm not sure yet");
  });

  it("says when practiced puzzles come back, and offers the others", () => {
    const records = games(6, (i) => [
      err(21, ["hung-piece"]),
      ...(i ? [] : [err(31, ["missed-fork"])]),
    ]);
    solved(records.map((r) => `${r.id}:21`));
    const { talk, action } = step(records);
    expect(talk.note).toContain("comes back in about 3 days");
    expect(action).toEqual({
      label: "Practice my other mistakes (1)",
      href: "/practice",
    });
  });

  it("shows a move again when there's nothing left to practice", () => {
    const { action } = step(
      games(6, () => [err(21, ["hung-piece"])]),
      []
    );
    expect(action).toEqual({
      label: "Look at one again",
      href: "/?review=g0&ply=21",
    });
  });

  it("without a repeated mistake, names where you lose the most", () => {
    const { talk } = step(games(5, (i) => (i ? [] : [err(21, [])])));
    expect(talk.text).toBe(
      "No mistake keeps coming back. You lose the most ground in the middlegame: 100% of it."
    );
    expect(step(games(5)).talk.text).toBe(
      "I went through 5 games and nothing went badly wrong."
    );
  });
});

describe("practicing one kind of mistake", () => {
  const all = puzzlesOf([
    game("a", [err(11, ["hung-piece"]), err(31, ["missed-fork"], 3)]),
  ]);
  const plies = (focus: unknown) => focusOn(all, focus).map((p) => p.error.ply);

  it("keeps the opening, or one pattern, and otherwise everything", () => {
    expect(plies("opening")).toEqual([11]);
    expect(plies("hung-piece")).toEqual([11]);
    expect(plies("deep")).toEqual([31]);
    expect(plies(undefined)).toEqual([11, 31]);
    expect(plies("toString")).toEqual([11, 31]);
  });
});
