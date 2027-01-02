// What the coach remembers about you from your earlier games, and the one or
// two times a game he brings it up. Everything he says is counted from the
// games saved on this device: when their order or number isn't certain, he
// says nothing. His words never contain a player's name.
import { Chess } from "chess.js";
import { atRisk, pieces, PIECE_NAME, safeFork, VALUE } from "@/lib/boardFacts";
import {
  CoachError,
  CoachGameRecord,
  PLAYED_KEY,
  Result,
  SAID_KEY,
  toCoachError,
} from "@/lib/coachHistory";
import { ERROR_CLASSES, MistakeTag } from "@/lib/commentary";
import { buildGameReport } from "@/lib/gameReport";
import { GameEval } from "@/types/eval";

// `kind` is what it's about, so he doesn't say the same thing twice in a row.
export interface Memory {
  kind: string;
  text: string;
  said: string; // to write down: the kind, and which wording he used
}
// Something he could say, in each of the ways he can say it.
interface Idea {
  kind: string;
  ways: string[];
}
export interface MoveMemory extends Memory {
  ply: number;
}
export interface ReviewMemories {
  story?: Memory; // in his summary of the game
  move?: MoveMemory; // at one of your mistakes
}

const DAY = 24 * 60 * 60 * 1000;
const WORDS = "no one two three four five six seven eight nine ten".split(" ");
const count = (n: number) => WORDS[n] ?? String(n);
const ORDINALS: Record<number, string> = {
  3: "third",
  5: "fifth",
  8: "eighth",
};
const ordinal = (n: number) => ORDINALS[n] ?? `${n}th`;

// How long a streak has to be for him to bring it up: not at every game.
const worthSaying = (n: number) =>
  n === 3 || n === 5 || n === 8 || (n > 8 && n % 4 === 0);

// "rematch" is his first wording, "rematch#2" his third.
export const kindOf = (said?: string) => said?.split("#")[0];
const wayOf = (said: string) => Number(said.split("#")[1] ?? 0) || 0;
const inWords = ({ kind, ways }: Idea, way: number): Memory => {
  const n = way % ways.length;
  return { kind, text: ways[n], said: n ? `${kind}#${n}` : kind };
};
// The wording after the one you heard last. `said` is oldest first.
const nextWords = (idea: Idea, said: (string | undefined)[]): Memory => {
  const last = [...said].reverse().find((s) => kindOf(s) === idea.kind);
  return inWords(idea, last === undefined ? 0 : wayOf(last) + 1);
};

// ---- what went wrong in a move -----------------------------------------------

const after = (fen: string, san?: string) => {
  try {
    const board = new Chess(fen);
    return san ? { board, move: board.move(san) } : undefined;
  } catch {
    return undefined;
  }
};

// The kinds of pieces that could be won after your move, for more than the
// move itself took (else it's a trade).
const openPieces = (e: CoachError): string[] => {
  const played = after(e.fenBefore, e.san);
  if (!played) return [];
  const { board, move } = played;
  const took = move.captured ? VALUE[move.captured] : 0;
  const open = pieces(board).filter(
    (p) =>
      p.color === e.color &&
      p.type !== "k" &&
      VALUE[p.type] >= 3 &&
      atRisk(board, p.square) > took
  );
  return [...new Set(open.map((p) => p.type))];
};

const allowsFork = (e: CoachError) =>
  !!after(e.fenBefore, e.san)
    ?.board.moves({ verbose: true })
    .some((m) => safeFork(m).length > 1);

// The habits one mistake shows, each checked on the board, because a tag alone
// also covers plain trades. "hung-piece:n" is a knight left open.
export const habitsIn = (e: CoachError): string[] => {
  const best = after(e.fenBefore, e.bestSan)?.move;
  const found: string[] = [];
  for (const tag of e.tags as MistakeTag[]) {
    if (tag === "hung-piece") {
      const open = openPieces(e);
      if (open.length) found.push(tag, ...open.map((p) => `${tag}:${p}`));
    } else if (tag === "allowed-fork") {
      if (allowsFork(e)) found.push(tag);
    } else if (tag === "missed-fork") {
      if (best && safeFork(best).length > 1) found.push(tag);
    } else if (tag === "missed-material") {
      if (best?.captured && atRisk(new Chess(best.before), best.to) > 0)
        found.push(tag);
    } else if (
      tag === "allowed-mate" ||
      tag === "missed-mate" ||
      tag === "threw-advantage"
    ) {
      found.push(tag);
    }
  }
  return found;
};

const HABITS: Record<string, string> = {
  "hung-piece": "a piece was left open",
  "allowed-fork": "you allowed a fork",
  "allowed-mate": "you left your king open to checkmate",
  "missed-mate": "a checkmate got away",
  "missed-material": "you missed a chance to win something",
  "missed-fork": "you missed a fork",
  "threw-advantage": "a good position slipped away",
};
const describeHabit = (habit: string) => {
  const [tag, piece] = habit.split(":");
  return piece
    ? `${piece === "q" ? "your" : "a"} ${PIECE_NAME[piece as keyof typeof PIECE_NAME]} was left open`
    : HABITS[tag];
};

// What he has to be talking about for the memory to fit right after it.
const TOPIC: Record<string, RegExp> = {
  "hung-piece": /\b(open|take|takes|taken|free|hanging)\b/i,
  "allowed-fork": /\b(fork|two|both)\b/i,
  "allowed-mate": /\b(mate|checkmate|king)\b/i,
  "missed-mate": /\b(mate|checkmate)\b/i,
  "missed-material": /\b(take|takes|taken|free|win|wins|won)\b/i,
  "missed-fork": /\b(fork|two|both)\b/i,
  "threw-advantage": /\b(winning|ahead|better|advantage)\b/i,
};

// One earlier game, as far as habits go. `unsure`: there may have been more
// mistakes than were kept.
interface Before {
  habits: string[];
  unsure: boolean;
}

// "That's the third game in a row …" for a mistake you just made. `before` is
// newest first; `complete` says nothing is missing at its old end.
const habitMemory = (
  mistake: CoachError,
  before: Before[],
  complete: boolean,
  ours: boolean
): Idea | undefined => {
  const mine = habitsIn(mistake);
  // The first thing wrong with the move is what he talks about.
  const tag = mine[0];
  if (!tag) return;
  const open = mine.filter((h) => h.startsWith(`${tag}:`));
  const habits = open.length === 1 ? [open[0], tag] : [tag];
  for (const habit of habits) {
    const gap = before.findIndex((g) => !g.habits.includes(habit));
    const known = gap === -1 ? complete : !before[gap].unsure;
    const streak = (gap === -1 ? before.length : gap) + 1;
    // Past eight games it would only be nagging.
    const what = describeHabit(habit);
    if (known && streak <= 8 && worthSaying(streak))
      return {
        kind: tag,
        ways: [
          `That's ${ours ? "our" : "the"} ${ordinal(streak)} game in a row where ${what}.`,
          `In ${ours ? "our last" : "the"} ${count(streak - 1)} games${ours ? "" : " before this one"}, ${what} too.`,
          `This is one to watch: that's ${count(streak)} games in a row where ${what}.`,
        ],
      };
    const lately = before.slice(0, 4);
    const times = 1 + lately.filter((g) => g.habits.includes(habit)).length;
    if (
      gap === 0 &&
      times >= 3 &&
      lately.length === 4 &&
      !lately.some((g) => g.unsure)
    )
      return {
        kind: tag,
        ways: [
          `That's ${count(times)} of ${ours ? "our" : "your"} last five games where ${what}.`,
          `I've seen this a few times now: in ${count(times)} of ${ours ? "our" : "your"} last five games, ${what}.`,
          `Here's something to watch: ${what} in ${count(times)} of ${ours ? "our" : "your"} last five games.`,
        ],
      };
  }
  return undefined;
};

// Something that went wrong in each of the last three games, but not now.
const avoidedMemory = (
  now: string[],
  before: Before[],
  ours: boolean
): Idea | undefined => {
  const last = before.slice(0, 3);
  if (last.length < 3) return;
  for (const tag of ["hung-piece", "allowed-fork"]) {
    if (now.includes(tag) || !last.every((g) => g.habits.includes(tag)))
      continue;
    const when = ours
      ? "our last three games"
      : "each of the three games before this one";
    return {
      kind: "avoided",
      ways: [
        `In ${when}, ${describeHabit(tag)}. Not this time!`,
        `In ${when}, ${describeHabit(tag)}. This one was different, well done!`,
      ],
    };
  }
  return undefined;
};

// ---- your games, in the order you played them --------------------------------

const header = (pgn: string | undefined, name: string) =>
  pgn?.match(new RegExp(`\\[${name} "([^"]*)"\\]`))?.[1];

// When a game can have been played. Only a date: any time that day. No date:
// any time before it was saved.
const playedWithin = (r: CoachGameRecord): { from: number; to: number } => {
  const utc = header(r.pgn, "UTCDate");
  const d = (utc ?? header(r.pgn, "Date") ?? r.date)?.match(
    /^(\d{4})\.(\d{2})\.(\d{2})$/
  );
  if (!d) return { from: -Infinity, to: r.savedAt };
  const day = Date.UTC(+d[1], +d[2] - 1, +d[3]);
  const t = header(r.pgn, "UTCTime")?.match(/^(\d{2}):(\d{2}):(\d{2})/);
  if (t) {
    const at = day + ((+t[1] * 60 + +t[2]) * 60 + +t[3]) * 1000;
    return { from: at, to: at };
  }
  // Only "Date" is the day where you were, up to 14 hours off.
  const off = utc ? 0 : 14 * 60 * 60 * 1000;
  return { from: day - off, to: day + DAY - 1 + off };
};

const movesOf = (r: CoachGameRecord) =>
  (r.pgn ?? "")
    .replace(/\[[^\]]*\]\s*/g, "")
    .replace(/\{[^}]*\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

// The same game, also when it was saved twice (pasted and from your account).
export const isSameGame = (a: CoachGameRecord, b: CoachGameRecord) =>
  a.id === b.id ||
  (a.movesCount === b.movesCount &&
    same(a.white, b.white) &&
    same(a.black, b.black) &&
    !!movesOf(a) &&
    movesOf(a) === movesOf(b));

export interface Trail {
  games: CoachGameRecord[]; // newest first
  complete: boolean; // no more games before these
}

// The games you played before this one, as far back as their order is certain.
export const gamesBefore = (
  current: CoachGameRecord,
  history: CoachGameRecord[]
): Trail => {
  const start = playedWithin(current);
  const others = history
    .filter((r) => !isSameGame(r, current))
    .filter((r, i, all) => all.findIndex((x) => isSameGame(x, r)) === i)
    .map((r) => ({ r, ...playedWithin(r) }))
    .filter((g) => g.from <= start.to)
    .sort((a, b) => b.to - a.to);
  const games: CoachGameRecord[] = [];
  let next = start.from;
  for (const g of others) {
    if (g.to >= next) return { games, complete: false };
    games.push(g.r);
    next = g.from;
  }
  return { games, complete: true };
};

const MAX_ERRORS = 10; // buildRecord keeps the worst ten
const beforeOf = (r: CoachGameRecord): Before => ({
  habits: (r.errors ?? []).flatMap(habitsIn),
  unsure: !r.errors || r.errors.length >= MAX_ERRORS,
});

// ---- game review ---------------------------------------------------------------

const LONG_ENOUGH = 40; // half moves: shorter games say little
const LONG_BREAK = 30 * DAY;
const NOT_A_PERSON =
  /^(\?|white|black|n\.?n\.?|anonymous|.*\b(stockfish|bot|computer|ai)\b.*)$/i;

const opponentOf = (r: CoachGameRecord) =>
  r.student === "w" ? r.black : r.white;
const bigMistakes = (r: CoachGameRecord) => r.blunders + r.mistakes;
const worstLoss = (r: CoachGameRecord) => r.moments[0]?.winLoss ?? 0;
const family = (r: CoachGameRecord) => r.opening?.split(":")[0];
const isWhole = (r: CoachGameRecord) =>
  r.movesCount >= LONG_ENOUGH && !header(r.pgn, "FEN");

const storyMemories = (
  now: CoachGameRecord,
  habits: string[],
  { games, complete }: Trail,
  history: CoachGameRecord[]
): (Idea | undefined)[] => {
  const inARow = (result: Result) => {
    const end = games.findIndex((g) => g.result !== result);
    if (end === -1) return complete ? games.length : 0;
    return games[end].result === "unknown" ? 0 : end;
  };
  const others = history.filter((r) => !isSameGame(r, now));

  const rematch = (): Idea | undefined => {
    const opponent = opponentOf(now);
    if (NOT_A_PERSON.test(opponent.trim())) return;
    const met = others.filter((r) => same(opponentOf(r), opponent));
    if (!met.length || !met.every((r) => games.includes(r))) return;
    const last = games.find((r) => met.includes(r))!;
    if (last.result === "loss" && now.result === "win")
      return {
        kind: "rematch",
        ways: [
          "The last time I saw you play this opponent, you lost. Not this time!",
          "You got your revenge! The last time I saw you play this opponent, you lost.",
          "You lost to this opponent the last time I saw you two play, so this one must feel great.",
        ],
      };
    if (last.result === "win" && now.result === "loss")
      return {
        kind: "rematch",
        ways: [
          "The last time I saw you play this opponent, you won, so I know you can do it.",
          "It didn't work out this time, but you won the last time I saw you play this opponent.",
          "You beat this opponent the last time I saw you two play. You can do it again.",
        ],
      };
    return undefined;
  };

  const cleaner = (): Idea | undefined => {
    const last = games.slice(0, 4);
    if (!isWhole(now) || bigMistakes(now) || worstLoss(now) >= 10) return;
    if (
      last.length < 4 ||
      !last.every((r) => bigMistakes(r) && worstLoss(r) >= 10)
    )
      return;
    return {
      kind: "cleaner",
      ways: [
        "The four games before this one all had a big mistake in them. This one didn't!",
        "I saw a big mistake in each of the four games before this one, but not here. Well done!",
      ],
    };
  };

  const best = (): Idea | undefined => {
    const accuracy = Math.round(now.accuracy);
    if (!isWhole(now) || games.filter(isWhole).length < 5) return;
    if (others.some((r) => Math.round(r.accuracy) >= accuracy)) return;
    return {
      kind: "best",
      ways: [
        "That's the most accurate game I've seen from you so far!",
        "I haven't seen you play a more accurate game than this one!",
      ],
    };
  };

  const relief = (): Idea | undefined => {
    const losses = inARow("loss");
    if (now.result !== "win" || losses < 3 || losses > 10) return;
    return {
      kind: "relief",
      ways: [
        `Before this one I saw you lose ${count(losses)} in a row, so this win must feel good.`,
        `I saw you lose ${count(losses)} in a row before this one. You kept going, and it paid off!`,
      ],
    };
  };

  const roll = (): Idea | undefined => {
    const wins = inARow("win") + 1;
    if (now.result !== "win" || !worthSaying(wins)) return;
    return {
      kind: "roll",
      ways: [
        `That's the ${ordinal(wins)} win in a row I've seen from you.`,
        `With this one, I've seen you win ${count(wins)} in a row. Very nice!`,
        `This win makes it ${count(wins)} in a row that I've seen from you!`,
      ],
    };
  };

  const opening = (): Idea | undefined => {
    const name = family(now);
    if (!name || !isWhole(now) || now.phaseLoss.opening >= 10) return;
    const last = games.find(
      (r) => family(r) === name && r.student === now.student
    );
    if (!last || !isWhole(last) || last.phaseLoss.opening < 20) return;
    return {
      kind: "opening",
      ways: [
        `The last time I saw you in the ${name}, the opening was hard for you. It went much better this time.`,
        `The ${name} gave you trouble the last time I saw you play it. This time the opening went much better.`,
      ],
    };
  };

  return [
    rematch(),
    isWhole(now)
      ? avoidedMemory(habits, games.map(beforeOf).slice(0, 3), false)
      : undefined,
    cleaner(),
    best(),
    relief(),
    opening(),
    roll(),
  ];
};

// The slips a record has no room for: the smallest ones, and any beyond ten.
export const leftOutSlips = (
  game: Chess,
  gameEval: GameEval,
  record: CoachGameRecord
): CoachError[] => {
  const kept = new Set(record.errors?.map((e) => e.ply));
  const history = game.history({ verbose: true });
  return buildGameReport(game, gameEval, record.student)
    .moves.filter(
      (m) =>
        m.color === record.student &&
        !!m.classification &&
        ERROR_CLASSES.includes(m.classification) &&
        !kept.has(m.idx)
    )
    .map((m) =>
      toCoachError(
        m,
        history[m.idx - 1]?.lan ?? "",
        gameEval.positions[m.idx - 1]?.lines ?? [],
        gameEval.positions[m.idx]?.lines[0]
      )
    );
};

// What he remembers when he goes through this game with you. `commentAt` is
// what he says about a move. `smallSlips` are the inaccuracies that a record
// leaves out.
export const recallForReview = ({
  record,
  history,
  commentAt,
  smallSlips = [],
  said = loadSaid(),
}: {
  record: CoachGameRecord;
  history: CoachGameRecord[];
  commentAt: (ply: number) => string | undefined;
  smallSlips?: CoachError[];
  said?: Said[];
}): ReviewMemories => {
  const trail = gamesBefore(record, history);
  // Games from before a long break are old stories.
  const times = [record, ...trail.games].map(playedWithin);
  const gap = trail.games.findIndex(
    (_, i) => times[i].from - times[i + 1].to > LONG_BREAK
  );
  const recent =
    gap === -1 ? trail : { games: trail.games.slice(0, gap), complete: false };
  if (recent.games.length < 3) return {};

  // Opened before: he says what he said then. Else, not what he said about
  // the last game you looked at.
  const then = said.find((s) => s.id === record.id);
  const last = said.at(-1);
  const words = (part: "story" | "move", idea?: Idea): Memory | undefined => {
    if (!idea) return;
    const before = then?.[part];
    if (then)
      return before && kindOf(before) === idea.kind
        ? inWords(idea, wayOf(before))
        : undefined;
    if (kindOf(last?.[part]) === idea.kind) return;
    return nextWords(
      idea,
      said.map((s) => s[part])
    );
  };

  const errors = [...(record.errors ?? [])].sort((a, b) => a.ply - b.ply);
  // Also the bare tags: his words about a move can still mention those.
  const habits = [...errors, ...smallSlips].flatMap((e) => [
    ...habitsIn(e),
    ...e.tags,
  ]);
  const story = storyMemories(record, habits, recent, history)
    .map((idea) => words("story", idea))
    .find((m) => !!m);

  let before: Before[] | undefined;
  let move: MoveMemory | undefined;
  const seen = new Set<string>();
  for (const e of errors) {
    const tag = habitsIn(e)[0];
    if (!tag || seen.has(tag)) continue;
    habitsIn(e).forEach((h) => seen.add(h));
    if (!TOPIC[tag].test(commentAt(e.ply) ?? "")) continue;
    before ??= recent.games.slice(0, 40).map(beforeOf);
    const m = words("move", habitMemory(e, before, recent.complete, false));
    if (m) {
      move = { ...m, ply: e.ply };
      break;
    }
  }
  return { story, move };
};

// ---- what he already said ------------------------------------------------------

export interface Said {
  id: string;
  story?: string; // Memory's `said`
  move?: string;
}
const MAX_SAID = 100;

const read = <T>(key: string): T[] => {
  try {
    const list = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const write = (key: string, list: unknown[]) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch (e) {
    console.error("Could not save what the coach remembers", e);
  }
};

export const loadSaid = () => read<Said>(SAID_KEY);

export const noteSaid = (id: string, { story, move }: ReviewMemories) => {
  const all = loadSaid();
  const entry = all.find((s) => s.id === id) ?? {
    id,
    story: story?.said,
    move: move?.said,
  };
  write(SAID_KEY, [...all.filter((s) => s.id !== id), entry].slice(-MAX_SAID));
};

// ---- games against the coach ---------------------------------------------------

// They stay out of your history, so he keeps a short list of his own.
export interface PlayedGame {
  at: number;
  result: Result | "left"; // left: you walked away before the end
  plies: number;
  mistakes: number;
  habits: string[];
  said?: string[]; // the memories he brought up: each one's `said`
}
const MAX_PLAYED = 50;

export const loadPlayed = () => read<PlayedGame>(PLAYED_KEY);
export const notePlayed = (game: PlayedGame) =>
  write(PLAYED_KEY, [...loadPlayed(), game].slice(-MAX_PLAYED));

const finishedBefore = (played: PlayedGame[]) => {
  const games = [...played].reverse();
  const end = games.findIndex((g) => g.result === "left");
  return {
    games: end === -1 ? games : games.slice(0, end),
    complete: end === -1 && games.length < MAX_PLAYED,
  };
};

const liveRow = (played: PlayedGame[], result: Result) => {
  const { games, complete } = finishedBefore(played);
  const end = games.findIndex((g) => g.result !== result);
  return end === -1 ? (complete ? games.length : 0) : end;
};

const firstNew = (
  ideas: (Idea | false | undefined)[],
  played: PlayedGame[]
): Memory | undefined => {
  const lately = played.at(-1)?.said?.map(kindOf);
  const idea = ideas.find((i): i is Idea => !!i && !lately?.includes(i.kind));
  return (
    idea &&
    nextWords(
      idea,
      played.flatMap((g) => g.said ?? [])
    )
  );
};

// How he starts a new game, instead of "Good luck!".
export const recallAtStart = (
  played = loadPlayed(),
  now = Date.now()
): Memory | undefined => {
  const last = played.at(-1);
  if (!last || last.result === "left") return;
  if (now - last.at > LONG_BREAK)
    return nextWords(
      {
        kind: "start-break",
        ways: [
          "It's been a while since our last game. Good to see you again!",
          "It's been a while! I'm glad you're back for another game.",
        ],
      },
      played.flatMap((g) => g.said ?? [])
    );
  const wins = liveRow(played, "win");
  const open = last.habits.find((h) => h.startsWith("hung-piece:"));
  return firstNew(
    [
      worthSaying(wins) && {
        kind: "start-roll",
        ways: [
          `You've won our last ${count(wins)} games, so I'd better wake up.`,
          `You've beaten me ${count(wins)} times in a row. I'd like a win too!`,
          `I've lost ${count(wins)} in a row to you. Time to do something about that!`,
        ],
      },
      last.result !== "win" &&
        !!open && {
          kind: "start-habit",
          ways: [
            `Last time ${describeHabit(open)}, so keep an eye on your pieces.`,
            `One thing from last time: ${describeHabit(open)}. Before you move, check that your pieces are safe.`,
            `Take your time and watch your pieces. Last time ${describeHabit(open)}.`,
          ],
        },
      last.result === "win" && {
        kind: "start-win",
        ways: [
          "You won last time, so I'll be careful.",
          "You beat me last time. Can you do it again?",
          "You got me last time, so now I want my revenge!",
          "I lost our last game. Let's see how this one goes!",
        ],
      },
      last.result === "loss" && {
        kind: "start-loss",
        ways: [
          "I won last time. Let's see if you can get me back!",
          "I won the last one. This one could be yours!",
          "Ready for your revenge? I won our last game.",
          "Our last game went my way. Show me what you've got!",
        ],
      },
      last.result === "draw" && {
        kind: "start-draw",
        ways: [
          "Last time was a draw. Let's settle it!",
          "We drew last time. Let's see who gets this one!",
          "Nobody won last time. Let's try that again!",
        ],
      },
    ],
    played
  );
};

// When he stops you at a mistake. `mistakes`: all of this game so far, the
// new one last. `words`: what he says about it.
export const recallAtMistake = (
  mistakes: CoachError[],
  words: string,
  played = loadPlayed()
): Memory | undefined => {
  const now = mistakes.at(-1);
  const tag = now && habitsIn(now)[0];
  if (!tag || !TOPIC[tag].test(words)) return;
  if (mistakes.slice(0, -1).some((e) => habitsIn(e).includes(tag))) return;
  const { games, complete } = finishedBefore(played);
  const before = games.map((g) => ({ habits: g.habits, unsure: false }));
  if (before.length < 2) return;
  return firstNew([habitMemory(now, before, complete, true)], played);
};

// At the end of a game. `instead`: it takes the place of his closing advice.
// `slips`: everything his words may call a mistake of yours in this game.
export const recallAtEnd = (
  game: Omit<PlayedGame, "at" | "said">,
  slips: CoachError[] = [],
  played = loadPlayed()
): (Memory & { instead?: boolean }) | undefined => {
  const { games } = finishedBefore(played);
  const last = games[0];
  const long = game.plies >= LONG_ENOUGH;
  const losses = liveRow(played, "loss");
  const wins = liveRow(played, "win") + 1;
  const clean = long &&
    !game.mistakes &&
    !slips.length &&
    last?.plies >= LONG_ENOUGH &&
    last.mistakes >= 3 && {
      kind: "end-clean",
      ways: [
        `Not one big mistake! Last time there were ${count(last.mistakes)}.`,
        `Last time you made ${count(last.mistakes)} big mistakes. This time, not one!`,
        `No big mistakes at all, and last time there were ${count(last.mistakes)}. Well done!`,
      ],
    };
  const memory = firstNew(
    [
      game.result === "win" &&
        losses >= 3 &&
        losses <= 10 && {
          kind: "end-relief",
          ways: [
            `I'd won our last ${count(losses)} games, so well done!`,
            `You got me! I'd won the ${count(losses)} games before this one.`,
          ],
        },
      clean,
      long &&
        avoidedMemory(
          [...game.habits, ...slips.flatMap((e) => e.tags)],
          games.map((g) => ({ habits: g.habits, unsure: false })),
          true
        ),
      game.result === "win" &&
        worthSaying(wins) && {
          kind: "end-roll",
          ways: [
            `That's ${count(wins)} wins in a row for you.`,
            `You've now beaten me ${count(wins)} times in a row!`,
            `That's ${count(wins)} in a row against me. I'll want a rematch!`,
          ],
        },
    ],
    played
  );
  return memory && { ...memory, instead: memory.kind === "end-clean" };
};
