import { describe, expect, it } from "vitest";
import { isDrawByRuleAt } from "@/lib/chess";
import { load } from "./fixtures";

describe("draw by rule at the end of a game", () => {
  it("spots a third repetition", () => {
    const { fens } = load("repetition");
    expect(isDrawByRuleAt(fens, fens.length - 1)).toBe("repetition");
    // Only the second time at move 2... Ng8: not a draw yet.
    expect(isDrawByRuleAt(fens, 4)).toBeNull();
  });

  it("spots the 50-move rule and bare kings", () => {
    expect(isDrawByRuleAt(["8/8/4k3/8/8/4K3/8/7R w - - 100 80"], 0)).toBe(
      "fifty"
    );
    expect(isDrawByRuleAt(["8/8/4k3/8/8/4K3/8/8 w - - 0 80"], 0)).toBe(
      "material"
    );
  });

  it("leaves a normal position alone", () => {
    const { fens } = load("ruyLopez");
    expect(isDrawByRuleAt(fens, fens.length - 1)).toBeNull();
  });

  it("the review scores a repetition draw as level, with no line to play", () => {
    const { gameEval } = load("repetition");
    const last = gameEval.positions.at(-1)!.lines[0];
    expect(last.cp).toBe(0);
    expect(last.pv).toEqual([]);
  });
});
