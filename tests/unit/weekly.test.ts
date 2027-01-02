import { describe, expect, it } from "vitest";
import { computeStats } from "@/lib/coachHistory";
import { nextStep } from "@/lib/nextStep";
import { weekNews } from "@/lib/weekly";
import { Played, record, Slip } from "./memoryGames";

const NOW = Date.UTC(2027, 0, 20, 18);
const DAY = 864e5;
let n = 0;
// Games this week or last, one list of slips for each.
const week = (daysAgo: number, slips: Slip[][], more: Partial<Played> = {}) =>
  slips.map((s, i) =>
    record({
      n: ++n,
      at: new Date(NOW - daysAgo * DAY - i * 36e5),
      result: "loss",
      slips: s,
      ...more,
    })
  );
const now = (slips: Slip[][], more?: Partial<Played>) => week(1, slips, more);
const before = (slips: Slip[][], more?: Partial<Played>) =>
  week(9, slips, more);
const text = (...games: ReturnType<typeof week>[]) =>
  weekNews(games.flat(), NOW)?.text;

const SIX: Slip[][] = [["knight", "bishop"], ["knight", "queen"], ["knight", "bishop"]]; // prettier-ignore

describe("your week next to the week before", () => {
  it("praises you for leaving fewer pieces hanging", () => {
    expect(text(now([["knight"], ["bishop"], [], []]), before(SIX))).toBe(
      "You left a piece hanging twice this past week, down from 6 times the week before. Nice work!"
    );
    expect(text(now([[], [], []]), before(SIX))).toBe(
      "You never left a piece hanging in the 3 games I saw this past week. The week before, it was 6 times. Nice work!"
    );
  });

  it("says so when it got worse", () => {
    expect(text(now(SIX), before([[], ["knight"], []]))).toBe(
      "You left a piece hanging 6 times this past week, up from once the week before."
    );
    expect(text(now(SIX), before([[], [], []]))).toBe(
      "You left a piece hanging 6 times this past week, and not once the week before."
    );
  });

  it("says nothing when it's about the same, or fewer only because you played less", () => {
    expect(text(now(SIX), before(SIX))).toBeUndefined();
    expect(
      text(now(SIX.slice(0, 3)), before([...SIX, ...SIX]))
    ).toBeUndefined();
  });

  it("needs three dated games in each week", () => {
    expect(text(now([[], []]), before(SIX))).toBeUndefined();
    expect(text(now([[], [], []]), before(SIX.slice(0, 2)))).toBeUndefined();
    expect(
      text(now([[], [], []], { at: undefined, savedAt: NOW }), before(SIX))
    ).toBeUndefined();
    expect(text(now([[], [], []]), week(15, SIX))).toBeUndefined();
  });

  describe("with games of different speeds", () => {
    const at = (tc: string, games: ReturnType<typeof week>) =>
      games.map((r) => ({ ...r, pgn: `[TimeControl "${tc}"]\n${r.pgn}` }));
    const clean: Slip[][] = [[], [], []];

    it("never compares bullet with rapid", () => {
      expect(
        text(at("60", now(SIX)), at("600", before(clean)))
      ).toBeUndefined();
      expect(
        text(at("600", now(clean)), at("60", before(SIX)))
      ).toBeUndefined();
      expect(
        text(at("1/86400", now(clean)), at("600", before(SIX)))
      ).toBeUndefined();
    });

    it("names the speed, and counts only its games", () => {
      const rapid = [
        at("600", now([["knight"], [], []])),
        at("900+10", before(SIX)),
      ];
      expect(text(...rapid, at("60", now([["knight", "queen"]])))).toBe(
        "In rapid, you left a piece hanging once this past week, down from 6 times the week before. Nice work!"
      );
      // One speed only: nothing to name.
      expect(text(...rapid)).toMatch(/^You left a piece hanging once/);
    });

    it("starts with the speed you play most", () => {
      const blitz = [
        at("180+2", now([...SIX, ["knight"]])),
        at("180", before(clean)),
      ];
      const rapid = [at("600", now(clean)), at("600", before(SIX))];
      expect(text(...rapid, ...blitz)).toMatch(/^In blitz, .* 7 times/);
    });

    it("leaves out games that don't say their speed", () => {
      expect(
        text(now(clean), before(SIX), at("600", now([[]])))
      ).toBeUndefined();
    });
  });

  it("doesn't count even trades as hanging pieces", () => {
    const trades: Slip[][] = [["trade", "trade"], ["trade", "trade"], []];
    expect(text(now(trades), before(SIX))).toMatch(/never left a piece/);
  });

  it("doesn't count a game saved twice", () => {
    const [a, b] = now([[], []]);
    expect(
      weekNews([a, b, { ...a, id: "copy" }, ...before(SIX)], NOW)
    ).toBeUndefined();
  });

  it("holds back the praise when the week went worse as a whole", () => {
    const bad = now([[], [], []]).map((r) => ({ ...r, blunders: 5 }));
    const news = weekNews([...bad, ...before(SIX)], NOW);
    expect(news).toMatchObject({ about: "blunder", better: false });
  });

  it("counts blunders when a game has more mistakes than were kept", () => {
    const many = Array<Slip>(10).fill("knight");
    expect(text(now([["knight"], [], []]), before([many, [], []]))).toMatch(
      /^You blundered once .* down from 10 times/
    );
  });
});

describe("the coach's first words", () => {
  const talk = (records: ReturnType<typeof week>) => {
    // nextStep looks at the real date
    const shift = Date.now() - NOW;
    const moved = records.map((r) => {
      const at = new Date(r.savedAt - 60_000 + shift).toISOString();
      const [d, t] = [at.slice(0, 10).replace(/-/g, "."), at.slice(11, 19)];
      const pgn = r
        .pgn!.replace(/UTCDate "[^"]*"/, `UTCDate "${d}"`)
        .replace(/UTCTime "[^"]*"/, `UTCTime "${t}"`);
      return { ...r, pgn };
    });
    return nextStep(moved, computeStats(moved), [], "").talk;
  };

  it("starts with your week, and doesn't repeat itself", () => {
    const { text, note, mood } = talk([
      ...now([["knight"], [], []]),
      ...before(SIX),
    ]);
    expect(text).toMatch(/^You left a piece hanging once this past week/);
    expect(note).toMatch(/still the first thing I'd work on/);
    expect(mood).toBe("happy");
  });

  it("then says what to work on when that's something else", () => {
    const forks = Array<Slip>(4).fill("fork");
    const { text, note } = talk([
      ...now([["knight"], forks.slice(0, 2), forks.slice(0, 2)]),
      ...before([[...SIX[0], "fork"], [...SIX[1], "fork"], ["fork", "fork", "fork"]]), // prettier-ignore
    ]);
    expect(text).toMatch(/left a piece hanging once/);
    expect(note).toMatch(/^Forks keep catching you/);
  });
});
