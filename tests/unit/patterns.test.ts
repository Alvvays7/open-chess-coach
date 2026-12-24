import { describe, expect, it } from "vitest";
import { punishDepth } from "@/lib/commentary";
import { findPatterns } from "@/lib/patterns";
import {
  buildRecord,
  CoachError,
  CoachGameRecord,
  fillMissingDepths,
  loadHistory,
  upsertRecord,
} from "@/lib/coachHistory";
import { load } from "./fixtures";
import { MoveClassification } from "@/types/enums";

const line = (pv: string[], mate?: number) => ({
  pv,
  cp: mate ? undefined : -500,
  mate,
  depth: 18,
  multiPv: 1,
});

describe("how far ahead the punishment came", () => {
  it("is 1 when the very next move wins material", () => {
    // 2. Qh5?? and the g6 pawn takes the queen.
    expect(
      punishDepth({
        fenBefore:
          "rnbqkbnr/pppppp1p/6p1/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
        uci: "d1h5",
        lineAfter: line(["g6h5", "b1c3"]),
      })
    ).toBe(1);
  });

  it("is 2 when it takes a check first", () => {
    // Ra2?, then ...Rb1+ Ke2 Rxh1 wins the knight.
    expect(
      punishDepth({
        fenBefore: "1r2k3/8/8/8/8/8/8/R3K2N w - - 0 1",
        uci: "a1a2",
        lineAfter: line(["b8b1", "e1e2", "b1h1", "a2a7"]),
      })
    ).toBe(2);
  });

  it("counts a forced mate by its length", () => {
    expect(
      punishDepth({
        fenBefore: "1r2k3/8/8/8/8/8/8/R3K2N w - - 0 1",
        uci: "a1a2",
        lineAfter: line(["b8b1"], -3),
      })
    ).toBe(3);
  });

  it("is 0 when the line is only a trade", () => {
    // 3. d4 exd4 Nxd4 Nxd4 Qxd4 Nf6: material stays level.
    expect(
      punishDepth({
        fenBefore:
          "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
        uci: "d2d4",
        lineAfter: line(["e5d4", "f3d4", "c6d4", "d1d4", "g8f6"]),
      })
    ).toBe(0);
  });
});

const err = (
  ply: number,
  tags: string[],
  winLoss: number,
  depth?: number
): CoachError => ({
  ply,
  label: `${Math.ceil(ply / 2)}. x`,
  san: "x",
  fenBefore: "",
  color: "w",
  classification: MoveClassification.Mistake,
  phase: "middlegame",
  goodMoves: [],
  tags,
  winLoss,
  depth,
});

const game = (id: string, errors: CoachError[]): CoachGameRecord => ({
  id,
  savedAt: 0,
  white: "Me",
  black: `Opp-${id}`,
  student: "w",
  result: "loss",
  accuracy: 70,
  opponentAccuracy: 80,
  movesCount: 40,
  blunders: 0,
  mistakes: errors.length,
  inaccuracies: 0,
  missedChances: 0,
  phaseLoss: { opening: 0, middlegame: 0, endgame: 0 },
  moments: [],
  errors,
});

describe("your patterns", () => {
  const records = [
    game("a", [
      err(11, ["hung-piece"], 30, 1),
      err(21, ["hung-piece"], 40, 1),
      err(31, ["allowed-fork"], 20, 2),
    ]),
    game("b", [err(15, ["hung-piece"], 10, 1), err(25, ["missed-quiet"], 5)]),
    game("c", [err(17, ["allowed-fork"], 25, 3), err(27, ["missed-quiet"], 5)]),
  ];

  it("lists what repeats, most often first", () => {
    const p = findPatterns(records);
    expect(p.map((x) => [x.id, x.count, x.games])).toEqual([
      ["hung-piece", 3, 2],
      ["allowed-fork", 2, 2],
      ["deep", 2, 2],
    ]);
    expect(p[0].title).toBe("Left a piece hanging");
    expect(p[2].title).toBe("Didn't see far enough ahead");
  });

  it("shows other moves than an earlier pattern, when it can", () => {
    // A hung piece that also took calculation to punish.
    const more = [...records, game("d", [err(19, ["hung-piece"], 50, 2)])];
    const [hung, deep] = findPatterns(more);
    expect(hung.examples[0]).toMatchObject({ recordId: "d", ply: 19 });
    expect(deep.id).toBe("deep");
    // d's move is already shown above: it comes last here.
    expect(deep.examples.map((e) => [e.recordId, e.ply])).toEqual([
      ["c", 17],
      ["a", 31],
      ["d", 19],
    ]);
  });

  it("shows one example per game before repeating a game", () => {
    const [hung] = findPatterns(records);
    expect(hung.examples.map((e) => [e.recordId, e.ply])).toEqual([
      ["a", 21],
      ["b", 15],
      ["a", 11],
    ]);
    expect(hung.examples[0]).toMatchObject({
      opponent: "Opp-a",
      label: "11. x",
    });
  });

  it("never leads with the catch-all quiet-move tag", () => {
    expect(findPatterns(records, 10).map((x) => x.id)).not.toContain(
      "missed-quiet"
    );
  });

  it("needs 3 games, and a pattern seen twice", () => {
    expect(findPatterns(records.slice(0, 2))).toEqual([]);
    const once = [
      game("a", [err(11, ["hung-piece"], 30)]),
      game("b", []),
      game("c", []),
    ];
    expect(findPatterns(once)).toEqual([]);
  });

  it("leaves mistakes of unknown depth out of the depth pattern", () => {
    const old = records.map((r) => ({
      ...r,
      errors: r.errors!.map((e) => ({ ...e, depth: undefined })),
    }));
    expect(findPatterns(old, 10).map((x) => x.id)).not.toContain("deep");
  });
});

describe("older games without depths", () => {
  it("get the same depths from their saved analysis", async () => {
    const { game, gameEval } = load("trapMate");
    // White (Gus) is the one who falls into the trap.
    const fresh = buildRecord(game, gameEval, "w");
    expect(fresh.errors!.length).toBeGreaterThan(0);
    expect(fresh.errors!.every((e) => e.depth !== undefined)).toBe(true);
    upsertRecord({
      ...fresh,
      errors: fresh.errors!.map((e) => ({ ...e, depth: undefined })),
    });
    expect(await fillMissingDepths(async () => undefined)).toBe(0);
    // Not looked for again on every visit…
    let asked = 0;
    const count = async () => {
      asked++;
      return gameEval;
    };
    expect(await fillMissingDepths(count)).toBe(0);
    expect(asked).toBe(0);
    // …until the game is reviewed again (its record is rebuilt).
    upsertRecord({
      ...fresh,
      errors: fresh.errors!.map((e) => ({ ...e, depth: undefined })),
    });
    expect(await fillMissingDepths(async () => gameEval)).toBe(1);
    expect(loadHistory()[0].errors!.map((e) => e.depth)).toEqual(
      fresh.errors!.map((e) => e.depth)
    );
    // Nothing left to fill.
    expect(await fillMissingDepths(async () => gameEval)).toBe(0);
  });

  it("keep a game deleted while the depths were being worked out", async () => {
    const { game, gameEval } = load("trapMate");
    const fresh = buildRecord(game, gameEval, "w");
    upsertRecord({
      ...fresh,
      errors: fresh.errors!.map((e) => ({ ...e, depth: undefined })),
    });
    const other = buildRecord(
      load("scholarsMate").game,
      load("scholarsMate").gameEval,
      "b"
    );
    const filled = await fillMissingDepths(async () => {
      // Meanwhile, on the Coach page: one game added, this one removed.
      upsertRecord(other);
      localStorage.setItem(
        "coach-history",
        JSON.stringify(loadHistory().filter((r) => r.id !== fresh.id))
      );
      return gameEval;
    });
    expect(filled).toBe(0);
    expect(loadHistory().map((r) => r.id)).toEqual([other.id]);
  });
});
