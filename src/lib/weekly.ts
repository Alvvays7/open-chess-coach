// How this past week went next to the week before, in your own numbers. Only
// from games whose date is known, and only when the change is clear. Each speed
// is compared with itself: a bullet week after a rapid one isn't a worse week.
import { parseTimeControl, speedOf } from "@/lib/clock";
import { CoachGameRecord, header, playedOn } from "@/lib/coachHistory";
import { habitsIn, isSameGame } from "@/lib/memory";

const DAY = 24 * 60 * 60 * 1000;
const MIN_GAMES = 3; // in each week
const MAX_ERRORS = 10; // a record keeps the worst ten: there may be more

const DID: Record<string, string> = {
  "hung-piece": "left a piece hanging",
  "allowed-fork": "walked into a fork",
  "allowed-mate": "let them force checkmate",
  "missed-mate": "missed a forced checkmate",
  "missed-material": "missed a chance to win material",
  "missed-fork": "missed a fork",
  "threw-advantage": "let a winning position slip",
  blunder: "blundered",
};

export interface WeekNews {
  about: string; // a habit, or "blunder"
  better: boolean;
  text: string;
}

const times = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;

interface Dated {
  r: CoachGameRecord;
  days: number; // how long ago
}

// "bullet", "blitz", "rapid" or "daily"; "" when the game doesn't say.
const speedIn = (r: CoachGameRecord) => {
  const tc = header(r.pgn, "TimeControl");
  const clock = parseTimeControl(tc);
  return clock ? speedOf(clock) : tc?.includes("/") ? "daily" : "";
};

export const weekNews = (
  records: CoachGameRecord[],
  now = Date.now()
): WeekNews | undefined => {
  const bySpeed = new Map<string, Dated[]>();
  records
    .filter((r, i) => records.findIndex((x) => isSameGame(x, r)) === i)
    .map((r) => ({ r, days: (now - (playedOn(r) ?? -Infinity)) / DAY }))
    // A game with only a date can seem to be a few hours ahead of you.
    .filter((g) => g.days > -1 && g.days < 14)
    .forEach((g) => {
      const speed = speedIn(g.r);
      bySpeed.set(speed, [...(bySpeed.get(speed) ?? []), g]);
    });

  // The speed you play most goes first. With more than one, the coach names
  // the one he means, so games that don't say theirs are left out.
  const mixed = bySpeed.size > 1;
  for (const [speed, games] of [...bySpeed].sort(
    (a, b) => b[1].length - a[1].length
  )) {
    if (mixed && !speed) continue;
    const news = newsIn(games);
    if (!news) continue;
    const text = mixed ? `In ${speed}, y${news.text.slice(1)}` : news.text;
    return { ...news, text };
  }
  return undefined;
};

// The news in games of one speed.
const newsIn = (dated: Dated[]): WeekNews | undefined => {
  const thisWeek = dated.filter((g) => g.days < 7);
  const lastWeek = dated.filter((g) => g.days >= 7);
  const games = thisWeek.length;
  const before = lastWeek.length;
  if (games < MIN_GAMES || before < MIN_GAMES) return undefined;

  const countIn = (week: Dated[], about: string) =>
    week.reduce(
      (n, { r }) =>
        n +
        (about === "blunder"
          ? r.blunders
          : (r.errors ?? []).filter((e) => habitsIn(e).includes(about)).length),
      0
    );
  const allKept = [...thisWeek, ...lastWeek].every(
    ({ r }) => r.errors && r.errors.length < MAX_ERRORS
  );
  const changes = Object.keys(DID)
    .filter((about) => about === "blunder" || allKept)
    .map((about) => {
      const n = countIn(thisWeek, about);
      const was = countIn(lastWeek, about);
      const [rate, rateWas] = [n / games, was / before];
      return {
        about,
        n,
        was,
        size: Math.abs(rate - rateWas),
        better: was - n >= 2 && rate <= rateWas * 0.67,
        worse: n - was >= 3 && rate >= rateWas * 1.5,
      };
    })
    // A habit says more than "blundered".
    .sort(
      (a, b) =>
        +(a.about === "blunder") - +(b.about === "blunder") || b.size - a.size
    );

  // No praise for one habit in a week that went worse as a whole.
  const worseWeek = changes.some((c) => c.about === "blunder" && c.worse);
  const better = worseWeek ? undefined : changes.find((c) => c.better);
  const news = better ?? changes.find((c) => c.worse);
  if (!news) return undefined;

  const { about, n, was } = news;
  const did = DID[about];
  const change = `${better ? "down" : "up"} from ${times(was)} the week before.`;
  const text = !n
    ? `You never ${did} in the ${games} games I saw this past week. The week before, it was ${times(was)}.`
    : was
      ? `You ${did} ${times(n)} this past week, ${change}`
      : `You ${did} ${times(n)} this past week, and not once the week before.`;
  return {
    about,
    better: !!better,
    text: better ? `${text} Nice work!` : text,
  };
};
