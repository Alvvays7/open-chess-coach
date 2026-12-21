import { describe, expect, it } from "vitest";
import {
  addMyName,
  buildRecord,
  clearHistory,
  findRecord,
  getGameId,
  includeRecord,
  isExcluded,
  mySideIn,
  removeRecord,
  upsertRecord,
  youSideIn,
} from "@/lib/coachHistory";
import { getGameFromPgn } from "@/lib/chess";
import { load } from "./fixtures";

describe("which side you played", () => {
  it("knows a game played here against the engine", () => {
    const g = getGameFromPgn('[White "Bot"]\n[Black "You"]\n\n1. e4 e5 *');
    expect(youSideIn(g)).toBe("b");
  });

  it("matches your saved names, ignoring case", () => {
    addMyName("hal");
    expect(mySideIn(load("trapMate").game)).toBe("b");
  });

  it("doesn't guess when both or neither name is yours", () => {
    expect(mySideIn(load("trapMate").game)).toBeUndefined();
    addMyName("Gus");
    addMyName("Hal");
    expect(mySideIn(load("trapMate").game)).toBeUndefined();
  });
});

describe("Don't count it", () => {
  it("keeps a removed game out until you add it back", () => {
    const { game, gameEval } = load("trapMate");
    const id = getGameId(game);
    upsertRecord(buildRecord(game, gameEval, "b"));
    expect(findRecord(id)).toBeTruthy();

    removeRecord(id);
    expect(findRecord(id)).toBeUndefined();
    expect(isExcluded(id)).toBe(true);

    includeRecord(buildRecord(game, gameEval, "b"));
    expect(findRecord(id)?.student).toBe("b");
    expect(isExcluded(id)).toBe(false);
  });

  it("Delete all forgets the removed list too", () => {
    const { game } = load("trapMate");
    removeRecord(getGameId(game));
    clearHistory();
    expect(isExcluded(getGameId(game))).toBe(false);
  });
});
