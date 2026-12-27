import { describe, expect, it } from "vitest";
import { ROADMAP } from "@/data/roadmap";
import { CoachStats } from "@/lib/coachHistory";
import { formatMetric, roadmapTalk, targetMet } from "@/lib/roadmapVoice";

const stats = (s: Partial<CoachStats>) =>
  ({
    games: 20,
    accuracy: 90,
    blundersPerGame: 0,
    mistakesPerGame: 0,
    missedChancesPerGame: 0,
    ...s,
  }) as CoachStats;
const say = (stage: number, s: CoachStats | null, extra = {}) =>
  roadmapTalk({
    stage: ROADMAP[stage - 1],
    knowsStage: true,
    stats: s,
    skillsLeft: 2,
    ...extra,
  });

describe("the coach on your stage", () => {
  it("names the stage and the next goal, in your numbers", () => {
    const { talk, cleared } = say(3, stats({ blundersPerGame: 2.3 }));
    expect(talk.text).toBe("You're in stage 3: Calculate and convert.");
    expect(talk.note).toBe(
      "Next goal: get down to 1.7 blunders a game. You're at 2.3 over your last 20 games."
    );
    expect(cleared).toBeUndefined();
  });

  it("never shows a goal you just missed as if you'd met it", () => {
    const [blunders] = ROADMAP[2].targets;
    const close = stats({ blundersPerGame: 1.74 });
    expect(targetMet(blunders, close)).toBe(false);
    expect(formatMetric(blunders, close)).toBe("1.74");
    expect(formatMetric(blunders, stats({ blundersPerGame: 1.66 }))).toBe(
      "1.7"
    );
  });

  it("waits for 10 games before checking goals", () => {
    expect(say(2, stats({ games: 4 })).talk.note).toContain("Review 6 more");
    expect(say(2, null).talk.note).toBe(
      "Review 10 of your games and I'll check your goals."
    );
  });

  it("offers the next stage once every goal is met, but not after the last", () => {
    expect(say(2, stats({}))).toMatchObject({
      cleared: true,
      talk: { text: "You cleared stage 2: See the tactics!" },
    });
    const last = say(6, stats({}));
    expect(last.cleared).toBeUndefined();
    expect(last.talk.note).toContain("the last 2 skills");
  });

  it("asks when it doesn't know, and says when you're past the end", () => {
    expect(say(1, null, { knowsStage: false }).talk.text).toBe(
      "Let's find where you are."
    );
    expect(say(6, stats({}), { beyondRating: 2300 }).talk.text).toContain(
      "you're at about 2300"
    );
  });
});
