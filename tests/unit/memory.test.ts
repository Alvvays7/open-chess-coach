// What the coach remembers from your earlier games: true, rare, and silent
// when he can't be sure.
import { beforeEach, describe, expect, it } from "vitest";
import { CoachGameRecord, clearHistory } from "@/lib/coachHistory";
import {
  habitsIn,
  kindOf,
  loadPlayed,
  loadSaid,
  notePlayed,
  noteSaid,
  PlayedGame,
  recallAtEnd,
  recallAtMistake,
  recallAtStart,
  recallForReview,
  Said,
} from "@/lib/memory";
import { Played, record, slip, Slip } from "./memoryGames";

const DAY = 24 * 60 * 60 * 1000;
const day = (n: number, hour = 12) => new Date(Date.UTC(2026, 0, n, hour));
const WORDS = "Your piece was open and they could take it, with a fork.";

const recall = (
  current: CoachGameRecord,
  history: CoachGameRecord[],
  said: Said[] = [],
  words = WORDS
) =>
  recallForReview({ record: current, history, said, commentAt: () => words });

// One game a day, oldest first, from what went wrong in each.
const days = (games: Partial<Played>[]) =>
  games.map((g, i) =>
    record({ n: i + 1, at: day(i + 1), result: "draw", ...g })
  );

beforeEach(() => window.localStorage.clear());

describe("in a game review", () => {
  it("counts a habit over games in a row, with the right piece", () => {
    const games = days([
      {},
      { slips: ["knight"] },
      { slips: ["knight"] },
      { slips: ["knight"] },
    ]);
    expect(recall(games[3], games).move).toEqual({
      kind: "hung-piece",
      said: "hung-piece",
      ply: 9,
      text: "That's the third game in a row where a knight was left open.",
    });
  });

  it("says a piece when it wasn't the same one each time", () => {
    const games = days([
      {},
      { slips: ["bishop"] },
      { slips: ["queen"] },
      { slips: ["knight"] },
    ]);
    expect(recall(games[3], games).move?.text).toBe(
      "That's the third game in a row where a piece was left open."
    );
  });

  it("keeps quiet at the second and the fourth game in a row", () => {
    const k: Partial<Played> = { slips: ["knight"] };
    const two = days([{}, {}, k, k]);
    expect(recall(two[3], two).move).toBeUndefined();
    const four = days([{}, k, k, k, k]);
    expect(recall(four[4], four).move).toBeUndefined();
  });

  it("doesn't take an even trade for a piece left open", () => {
    expect(habitsIn(slip("trade", "w", 9))).toEqual([]);
    const games = days([
      {},
      { slips: ["trade"] },
      { slips: ["trade"] },
      { slips: ["knight"] },
    ]);
    expect(recall(games[3], games).move).toBeUndefined();
  });

  it("only speaks up where his words are about the same thing", () => {
    const games = days([{}, ...Array(3).fill({ slips: ["knight"] })]);
    const quiet = recall(games[3], games, [], "Castling was better here.");
    expect(quiet.move).toBeUndefined();
  });

  it("never brings up later games when you open an old one", () => {
    const games = days([
      {},
      {},
      {},
      { slips: ["knight"] },
      { slips: ["knight"] },
      { slips: ["knight"] },
    ]);
    expect(recall(games[3], games)).toEqual({});
  });

  it("counts a game once, also when it was saved twice", () => {
    const k: Partial<Played> = { slips: ["knight"] };
    const games = days([{}, {}, k, k]);
    const twice = { ...games[2], id: "pasted" };
    const again = { ...games[3], id: "also-pasted" };
    expect(recall(games[3], [...games, twice, again]).move).toBeUndefined();
  });

  it("keeps quiet with too few games, or when their order isn't known", () => {
    const k: Partial<Played> = { slips: ["knight"] };
    const few = days([k, k, k]);
    expect(recall(few[2], few)).toEqual({});
    const undated = [1, 2, 3, 4].map((n) =>
      record({ n, result: "loss", slips: ["knight"], savedAt: n * DAY })
    );
    expect(recall(undated[3], undated)).toEqual({});
    const sameDay = [1, 2, 3, 4].map((n) =>
      record({ n, at: day(5), dayOnly: true, result: "loss", ...k })
    );
    expect(recall(sameDay[3], sameDay)).toEqual({});
  });

  it("leaves games from before a long break alone", () => {
    const old = days([{}, {}, { slips: ["knight"] }, { slips: ["knight"] }]);
    const now = record({
      n: 9,
      at: day(90),
      result: "loss",
      slips: ["knight"],
    });
    expect(recall(now, [...old, now])).toEqual({});
  });

  it("notices what you avoided this time", () => {
    const games = days([
      { slips: ["knight"] },
      { slips: ["queen"] },
      { slips: ["bishop"] },
      { slips: ["fork"] },
    ]);
    expect(recall(games[3], games).story?.text).toBe(
      "In each of the three games before this one, a piece was left open. Not this time!"
    );
    // Not when his words may still call a move just that.
    games[3].errors!.push(slip("trade", "w", 21));
    expect(recall(games[3], games).story?.kind).not.toBe("avoided");
  });

  it("remembers your last game against the same opponent", () => {
    const won = days([
      { opponent: "Ivy", result: "loss" },
      {},
      {},
      { opponent: "ivy", result: "win" },
    ]);
    const { text } = recall(won[3], won).story!;
    expect(text).toBe(
      "The last time I saw you play this opponent, you lost. Not this time!"
    );
    expect(text).not.toMatch(/ivy/i);
    for (const r of won.slice(0, 1).concat(won[3])) r.black = "Stockfish 17";
    expect(recall(won[3], won).story).toBeUndefined();
  });

  it("notices your best game", () => {
    const games = days(
      [60, 71, 65, 80, 74, 91].map((accuracy) => ({ accuracy }))
    );
    expect(recall(games[5], games).story?.kind).toBe("best");
    games[2].accuracy = 91.3;
    expect(recall(games[5], games).story).toBeUndefined();
  });

  it("doesn't say the same kind of thing in two games in a row", () => {
    const games = days(
      [60, 71, 65, 80, 74, 91].map((accuracy) => ({ accuracy }))
    );
    expect(
      recall(games[5], games, [{ id: "other", story: "best" }]).story
    ).toBeUndefined();
  });

  it("says the same again when you open the same game again", () => {
    const games = days(
      [60, 71, 65, 80, 74, 91].map((accuracy) => ({ accuracy }))
    );
    const first = recall(games[5], games);
    noteSaid(games[5].id, first);
    noteSaid(games[5].id, {});
    expect(recall(games[5], games, loadSaid())).toEqual(first);
    expect(loadSaid()).toHaveLength(1);
  });
});

const live = (g: Partial<PlayedGame>): PlayedGame => ({
  at: Date.now() - DAY,
  result: "loss",
  plies: 60,
  mistakes: 0,
  habits: [],
  ...g,
});

describe("in a game against him", () => {
  it("wishes you luck the first time, then remembers last time", () => {
    expect(recallAtStart([])).toBeUndefined();
    expect(recallAtStart([live({ result: "win" })])?.text).toBe(
      "You won last time, so I'll be careful."
    );
    expect(recallAtStart([live({ result: "left" })])).toBeUndefined();
    const long = live({ at: Date.now() - 45 * DAY });
    expect(recallAtStart([long])?.text).toMatch(/^It's been a while/);
  });

  it("doesn't start two games in a row the same way", () => {
    const said = ["start-loss"];
    expect(recallAtStart([live({}), live({ said })])).toBeUndefined();
  });

  it("recognises a mistake from the games before", () => {
    const habits = ["hung-piece", "hung-piece:n"];
    const played = [live({}), live({ habits }), live({ habits })];
    const now = slip("knight", "w", 9);
    expect(recallAtMistake([now], WORDS, played)?.text).toBe(
      "That's our third game in a row where a knight was left open."
    );
    // Only the first time in a game.
    expect(
      recallAtMistake([slip("queen", "w", 5), now], WORDS, played)
    ).toBeUndefined();
    // A game you walked away from hides what came before it.
    const left = [...played.slice(0, 2), live({ result: "left" }), played[2]];
    expect(recallAtMistake([now], WORDS, left)).toBeUndefined();
  });

  it("notices a cleaner game than last time", () => {
    const game = {
      result: "loss" as const,
      plies: 60,
      mistakes: 0,
      habits: [],
    };
    const played = [live({ mistakes: 4 })];
    expect(recallAtEnd(game, [], played)).toMatchObject({
      text: "Not one big mistake! Last time there were four.",
      instead: true,
    });
    // Also a mistake you took back is one.
    expect(recallAtEnd(game, [slip("fork", "w", 9)], played)).toBeUndefined();
    expect(recallAtEnd({ ...game, plies: 12 }, [], played)).toBeUndefined();
  });

  it("puts it differently the next time", () => {
    const won = (said: string[]) => live({ result: "win", said });
    const starts = [won([])];
    const heard: string[] = [];
    for (let i = 0; i < 5; i++) {
      const next = recallAtStart([
        ...starts,
        live({ result: "loss" }),
        won([]),
      ])!;
      heard.push(next.text);
      starts.push(won([next.said]));
    }
    expect(new Set(heard.slice(0, 4)).size).toBe(4);
    expect(heard[4]).toBe(heard[0]);
  });

  it("has a second way to say the rare things", () => {
    const lost = [1, 2, 3].map(() => live({}));
    const win = { result: "win" as const, plies: 60, mistakes: 1, habits: [] };
    expect(recallAtEnd(win, [], lost)?.text).toMatch(/^I'd won our last three/);
    lost[0].said = ["end-relief"];
    expect(recallAtEnd(win, [], lost)?.text).toBe(
      "You got me! I'd won the three games before this one."
    );
    const at = Date.now() - 45 * DAY;
    const back = [live({ at, said: ["start-break"] }), live({ at })];
    expect(recallAtStart(back)?.text).toMatch(/glad you're back/);
  });

  it("is forgotten when you delete your history", () => {
    notePlayed(live({}));
    noteSaid("a", {});
    expect(loadPlayed()).toHaveLength(1);
    clearHistory();
    expect([loadPlayed(), loadSaid()]).toEqual([[], []]);
  });

  it("survives broken saved data", () => {
    window.localStorage.setItem("coach-played", "{oops");
    window.localStorage.setItem("coach-said", '"x"');
    expect([loadPlayed(), loadSaid()]).toEqual([[], []]);
  });
});

// ---- simulated players ---------------------------------------------------------

// The same numbers each time.
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const COUNTS = "zero one two three four five six seven eight nine ten".split(
  " "
);
const RANKS: Record<string, number> = { third: 3, fifth: 5, eighth: 8 };
const num = (word = "") => {
  const n = COUNTS.indexOf(word.toLowerCase());
  return n >= 0 ? n : (RANKS[word] ?? parseInt(word));
};
const THINGS: [RegExp, Slip[]][] = [
  [/a knight was left open/, ["knight"]],
  [/a bishop was left open/, ["bishop"]],
  [/your queen was left open/, ["queen"]],
  [/a piece was left open/, ["knight", "bishop", "queen"]],
  [/you allowed a fork/, ["fork"]],
];

// Checks a sentence against what really happened, without the memory module:
// `past` is every saved game before this one, newest first.
const isTrue = (text: string, now: Played, past: Played[]): boolean => {
  const thing = THINGS.find(([re]) => re.test(text))?.[1];
  const has = (g: Played) => !!g.slips?.some((s) => thing!.includes(s));
  const run = (test: (g: Played) => boolean) => {
    let n = 0;
    while (past[n] && test(past[n])) n++;
    return n;
  };
  let m;
  if (
    (m =
      text.match(/the (\w+) game in a row/) ??
      text.match(/that's (\w+) games in a row/))
  )
    return has(now) && run(has) + 1 === num(m[1]);
  if ((m = text.match(/^In the (\w+) games before this one, .* too\.$/)))
    return has(now) && run(has) === num(m[1]);
  if ((m = text.match(/(\w+) of your last five/)))
    return has(now) && 1 + past.slice(0, 4).filter(has).length === num(m[1]);
  if (/in each of the three games before/i.test(text))
    return !has(now) && past.length >= 3 && past.slice(0, 3).every(has);
  if (/this opponent/.test(text)) {
    const last = past.find((g) => g.opponent === now.opponent)!;
    const lost = /you lost|You lost/.test(text);
    if (!lost && !/you won|You beat/.test(text)) return false;
    return lost
      ? last.result === "loss" && now.result === "win"
      : last.result === "win" && now.result === "loss";
  }
  if (/The four games before this one|each of the four games before/.test(text))
    return !now.slips?.length && past.slice(0, 4).every((g) => g.slips?.length);
  if (/most accurate game|a more accurate game/.test(text))
    return past.every((g) => g.accuracy! < now.accuracy!);
  if ((m = text.match(/lose (\w+) in a row/)))
    return (
      now.result === "win" && run((g) => g.result === "loss") === num(m[1])
    );
  if (
    (m =
      text.match(/the (\w+) win in a row/) ??
      text.match(/(?:you win|makes it) (\w+) in a row/))
  )
    return (
      now.result === "win" && run((g) => g.result === "win") + 1 === num(m[1])
    );
  if (
    (m =
      text.match(/saw you in the (.+), the opening was hard/) ??
      text.match(/^The (.+) gave you trouble the last time/))
  ) {
    const last = past.find((g) => g.opening === m![1] && g.you === now.you)!;
    return last.openingLoss! >= 20 && now.openingLoss! < 10;
  }
  return false; // something nobody checks
};

// A sentence without what differs between games, to compare the wording.
const shape = (text: string) =>
  text
    .replace(/Italian Game|Sicilian Defense/, "X")
    .replace(/(a|your) (knight|bishop|queen|piece) was left open/i, "X")
    .replace(/\b(two|three|four|five|seven|eight|third|fifth|eighth)\b/gi, "N");

describe("over many simulated players", () => {
  const spoken: string[] = [];
  const chats: string[] = []; // against him
  const pick2 = <T>(roll: () => number, list: T[]) =>
    list[Math.floor(roll() * list.length)];
  let reviews = 0;

  it.each(Array.from({ length: 40 }, (_, i) => i))("player %i", (seed) => {
    const roll = dice(seed * 7919 + 13);
    const pick = <T>(list: T[]) => list[Math.floor(roll() * list.length)];
    const habit = pick<Slip>(["knight", "bishop", "queen", "fork"]);
    const often = roll();
    const wins = 0.2 + roll() * 0.6;
    let at = Date.UTC(2026, 0, 1, 9);
    const games: Played[] = Array.from({ length: seed % 27 }, (_, n) => {
      // Mostly hours or days apart, now and then months.
      at += roll() < 0.04 ? 60 * DAY : (0.02 + roll() * 3) * DAY;
      const slips: Slip[] = [];
      if (roll() < often) slips.push(habit);
      if (roll() < 0.25) slips.push(pick<Slip>(["knight", "queen", "fork"]));
      if (roll() < 0.1) slips.push("trade");
      const luck = roll();
      return {
        n: n + 1,
        at: new Date(at),
        result: luck < wins ? "win" : luck < 0.93 ? "loss" : "draw",
        you: pick<"w" | "b">(["w", "b"]),
        opponent: pick(["Hal", "Ivy", "Moe", `Guest${n}`, `Guest${n}`]),
        slips: slips.filter((s, i) => slips.indexOf(s) === i),
        accuracy: Math.round(55 + roll() * 40),
        moves: roll() < 0.15 ? 24 : 70,
        opening: pick(["Italian Game", "Sicilian Defense"]),
        openingLoss: pick([0, 5, 12, 30]),
      };
    });

    // Reviewed in any order, some deleted again, some never, some twice.
    const order = games
      .flatMap((g) => (roll() < 0.12 ? [] : roll() < 0.15 ? [g, g] : [g]))
      .map((g) => ({ g, key: seed % 3 ? g.n : roll() }))
      .sort((a, b) => a.key - b.key)
      .map(({ g }) => g);
    let saved: Played[] = [];
    const first = new Map<number, string>();
    const heard = new Map<string, string>(); // kind -> how he last put it
    const told = new Map<number, (string | undefined)[]>();
    // Some have heard him before, so every wording gets its turn.
    if (seed % 2)
      window.localStorage.setItem(
        "coach-said",
        JSON.stringify([
          ...[
            "rematch",
            "avoided",
            "cleaner",
            "best",
            "relief",
            "opening",
            "roll",
          ].map((kind) => ({
            id: `old-${kind}`,
            story: `${kind}#${seed % 3}`,
          })),
          { id: "old" },
        ])
      );
    let previous: Said = { id: "" };

    for (const g of order) {
      if (!saved.includes(g)) saved.push(g);
      if (roll() < 0.05) saved = saved.filter((x) => x === g || roll() > 0.2);
      const now = record(g);
      const memories = recallForReview({
        record: now,
        history: saved.map(record),
        commentAt: () => WORDS,
      });
      reviews++;
      const past = saved
        .filter((x) => x.at! < g.at!)
        .sort((a, b) => +b.at! - +a.at!);
      for (const m of [memories.story, memories.move]) {
        if (!m) continue;
        spoken.push(m.text);
        expect(isTrue(m.text, g, past), `${m.text} (game ${g.n})`).toBe(true);
        expect(m.text).not.toMatch(/Hal|Ivy|Moe|Guest|Gus|undefined|NaN/);
      }
      const { story, move } = memories;
      if (!first.has(g.n)) {
        if (story) expect(story.kind).not.toBe(previous.story);
        if (move) expect(move.kind).not.toBe(previous.move);
        for (const m of [story, move])
          if (m) expect(shape(m.text)).not.toBe(heard.get(m.kind));
        told.set(g.n, [story?.said, move?.said]);
      } else {
        const [s, m] = told.get(g.n)!;
        if (story) expect(story.said).toBe(s);
        if (move) expect(move.said).toBe(m);
      }
      for (const m of [story, move]) if (m) heard.set(m.kind, shape(m.text));
      first.set(g.n, "seen");
      noteSaid(now.id, memories);
      previous = { id: now.id, story: story?.kind, move: move?.kind };
    }
  });

  it.each(Array.from({ length: 30 }, (_, i) => i))("rival %i", (seed) => {
    const roll = dice(seed * 104729 + 7);
    const often = roll();
    const past: { result: string; slips: Slip[] }[] = [];
    let before: string[] = [];
    const heard = new Map<string, string>();
    for (let n = 0; n < 20; n++) {
      const said: string[] = [];
      const say = (
        m: { kind: string; text: string; said: string } | undefined,
        ok: boolean
      ) => {
        if (!m) return;
        expect(ok, `${m.text} (game ${n})`).toBe(true);
        expect(before.map(kindOf)).not.toContain(m.kind);
        expect(shape(m.text)).not.toBe(heard.get(m.kind));
        heard.set(m.kind, shape(m.text));
        said.push(m.said);
        chats.push(m.text);
      };
      const last = past[0];
      const row = (test: (g: (typeof past)[number]) => boolean) => {
        const end = past.findIndex((g) => !test(g));
        return end === -1 ? past.length : end;
      };
      const start = recallAtStart();
      const opening = start?.text ?? "";
      const streak =
        opening.match(/won our last (\w+) games/) ??
        opening.match(/beaten me (\w+) times/) ??
        opening.match(/I've lost (\w+) in a row/);
      say(
        start,
        streak
          ? row((g) => g.result === "win") === num(streak[1])
          : /was left open/.test(opening)
            ? last.slips.some((s) => opening.includes(s))
            : /You won|You beat me|You got me|I lost/.test(opening)
              ? last.result === "win"
              : /I won|went my way/.test(opening)
                ? last.result === "loss"
                : /a draw|We drew|Nobody won/.test(opening) &&
                  last.result === "draw"
      );
      const slips: Slip[] =
        roll() < often ? [pick2(roll, ["knight", "queen", "fork"])] : [];
      const errors = slips.map((s) => slip(s, "w", 9));
      if (errors.length) {
        const m = recallAtMistake(errors, WORDS);
        const thing = THINGS.find(([re]) => re.test(m?.text ?? ""))?.[1] ?? [];
        const has = (g: { slips: Slip[] }) =>
          g.slips.some((s) => thing.includes(s));
        const text = m?.text ?? "";
        const nth =
          text.match(/our (\w+) game in a row/) ??
          text.match(/that's (\w+) games in a row/);
        const earlier = text.match(/^In our last (\w+) games, .* too\.$/);
        const some = text.match(/(\w+) of our last five/);
        say(
          m,
          has({ slips }) &&
            (nth
              ? row(has) + 1 === num(nth[1])
              : earlier
                ? row(has) === num(earlier[1])
                : 1 + past.slice(0, 4).filter(has).length === num(some?.[1]))
        );
      }
      const left = roll() < 0.06;
      const luck = roll();
      const result = left
        ? "left"
        : luck < 0.45
          ? "win"
          : luck < 0.9
            ? "loss"
            : "draw";
      const game = {
        result: result as PlayedGame["result"],
        plies: 60,
        mistakes: slips.length * 3,
        habits: errors.flatMap(habitsIn),
      };
      if (!left) {
        const m = recallAtEnd(game, errors);
        const text = m?.text ?? "";
        const thing = THINGS.find(([re]) => re.test(text))?.[1] ?? [];
        const lost =
          text.match(/I'd won our last (\w+) games/) ??
          text.match(/I'd won the (\w+) games before/);
        const clean =
          text.match(/there were (\w+)\./) ??
          text.match(/you made (\w+) big mistakes/);
        const won =
          text.match(/That's (\w+) wins in a row/) ??
          text.match(/beaten me (\w+) times/) ??
          text.match(/That's (\w+) in a row against me/);
        say(
          m,
          lost
            ? result === "win" &&
                row((g) => g.result === "loss") === num(lost[1])
            : clean
              ? !slips.length && last.slips.length * 3 === num(clean[1])
              : won
                ? result === "win" &&
                  row((g) => g.result === "win") + 1 === num(won[1])
                : /in our last three games/i.test(text) &&
                  !slips.some((s) => thing.includes(s)) &&
                  past
                    .slice(0, 3)
                    .every((g) => g.slips.some((s) => thing.includes(s)))
        );
      }
      notePlayed({ ...game, at: Date.now(), said });
      past.unshift({ result, slips });
      before = said;
    }
  });

  it("speaks up now and then, not all the time", () => {
    const share = spoken.length / reviews;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.6);
    if (process.env.SAMPLE)
      require("fs").writeFileSync(
        process.env.SAMPLE,
        `${spoken.length} in ${reviews} reviews\n${spoken.join("\n")}\nLIVE\n${chats.join("\n")}`
      );
  });
});
