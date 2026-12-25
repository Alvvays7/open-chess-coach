import { describe, expect, it } from "vitest";
import {
  buildGameSummaryPrompt,
  buildWeeklyPlanPrompt,
  COACH_SYSTEM,
} from "@/lib/coach";
import { buildGameReport } from "@/lib/gameReport";
import { buildRecord, computeStats } from "@/lib/coachHistory";
import { tidyLine } from "@/components/coachText";
import { load } from "./fixtures";

describe("the game summary prompt", () => {
  it("names no one, even in the result line", () => {
    const { game, gameEval } = load("trapMate");
    game.setHeader("Termination", "Hal won by checkmate");
    const headers = game.getHeaders();
    const prompt = buildGameSummaryPrompt({
      report: buildGameReport(game, gameEval, "w"),
      student: "w",
      headers,
      accuracy: gameEval.accuracy,
    });
    expect(headers.White).toBe("Gus");
    expect(prompt).not.toMatch(/Gus|Hal/);
    expect(prompt).toMatch(/\(Black won by checkmate\)/);
  });
});

describe("the weekly plan prompt", () => {
  it("offers only real Lichess themes and plain moves", () => {
    const { game, gameEval } = load("trapMate");
    const records = [
      { ...buildRecord(game, gameEval, "w"), id: "a", savedAt: 0 },
    ];
    const prompt = buildWeeklyPlanPrompt({
      stats: computeStats(records)!,
      records,
    });
    expect(prompt).toMatch(/only these themes: Hanging piece, Fork/);
    expect(COACH_SYSTEM).toMatch(/no LaTeX, no backticks/);
  });
});

describe("AI text on the page", () => {
  it("tidies markdown the page doesn't draw", () => {
    expect(tidyLine("missing `Bxc4` on move 23").text).toBe(
      "missing Bxc4 on move 23"
    );
    expect(tidyLine("### Day 1")).toEqual({ text: "Day 1", heading: true });
    expect(tidyLine("* Play one game").text).toBe("• Play one game");
    expect(tidyLine("- Play one game").text).toBe("• Play one game");
    expect(tidyLine("a *quiet* move").text).toBe("a quiet move");
    expect(
      tidyLine("lets Black play $c6$, so $10.\\text{ Qc2}$ was safer").text
    ).toBe("lets Black play c6, so 10. Qc2 was safer");
  });

  it("leaves bold, minus signs and maths alone", () => {
    expect(tidyLine("**Day 1:** puzzles").text).toBe("**Day 1:** puzzles");
    expect(tidyLine("eval -1.5 → -3").text).toBe("eval -1.5 → -3");
    expect(tidyLine("2 * 3 = 6").text).toBe("2 * 3 = 6");
  });
});

describe("AI errors in plain words", () => {
  it("says what went wrong, and what to do", async () => {
    const { plainError } = await import("@/lib/ai");
    expect(
      plainError(400, "API key not valid. Please pass a valid API key.")
    ).toBe("Your API key wasn't accepted. Check that you copied all of it.");
    expect(
      plainError(
        429,
        "You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generate_content_free_tier_requests, limit: 20\nPlease retry in 41.53s."
      )
    ).toBe(
      "That's too many questions in a short time for a free key. Wait 42 seconds and try again."
    );
    expect(
      plainError(
        429,
        "Quota exceeded for quota metric 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'"
      )
    ).toMatch(/today's free AI questions/);
    expect(
      plainError(
        429,
        "You exceeded your current quota, please check your plan and billing details."
      )
    ).toMatch(/run out of credit/);
    expect(plainError(503, "The model is overloaded.")).toMatch(
      /busy right now/
    );
    expect(plainError(400, "Invalid JSON payload")).toBe(
      "400: Invalid JSON payload"
    );
  });
});
