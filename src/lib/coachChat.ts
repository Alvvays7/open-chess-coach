// The AI chats on the Coach page and in the review. The AI gets a short summary of facts from
// Stockfish's review of the student's games and only puts them into words:
// it never sees opponents' names, and every move it may mention is listed
// with an id ("M3") that the page turns into a link to that move.
import {
  CoachGameRecord,
  CoachStats,
  playedAt,
  sortByPlayed,
} from "@/lib/coachHistory";
import {
  gameTime,
  moveTimes,
  parseClocks,
  parseTimeControl,
  speedOf,
  summarizeTime,
  timeFindings,
} from "@/lib/clock";
import { Chess } from "chess.js";
import { GameEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { moveLineUciToSan } from "@/lib/chess";
import { buildGameReport, formatMoveLabel } from "@/lib/gameReport";
import { TAG_NAMES, MistakeTag, punishDepth } from "@/lib/commentary";
import { findPatterns } from "@/lib/patterns";

export interface ChatMove {
  ply: number;
  label: string; // "23. Nc3"
  recordId?: string; // a saved game; none for the game being reviewed
  opponent?: string; // shown on the page only, never sent
}

export interface CoachProfile {
  text: string;
  moves: Record<string, ChatMove>; // by id: "M1"
}

const MAX_GAMES = 20;
const MAX_MOVES = 15;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export interface ProfileInput {
  records: CoachGameRecord[];
  stats: CoachStats;
  rating?: number;
  goal?: number;
  ratingSite?: string; // "Chess.com rapid"
}

export const buildCoachProfile = (p: ProfileInput): CoachProfile => {
  const { stats: s } = p;
  // Newest first: "G1" is the latest game.
  const games = sortByPlayed(p.records).reverse().slice(0, MAX_GAMES);
  const gameNo = new Map(games.map((r, i) => [r.id, i + 1]));
  const lines: string[] = [];

  lines.push(
    `Reviewed games: ${s.games} (${s.wins} wins, ${s.losses} losses, ${s.draws} draws).`
  );
  if (p.rating || p.goal)
    lines.push(
      `Rating: ${p.rating ?? "unknown"}, goal: ${p.goal ?? "not set"}${p.ratingSite ? ` (${p.ratingSite})` : ""}.`
    );
  lines.push(
    `Average accuracy ${s.accuracy.toFixed(1)}% (last 5 games ${s.recentAccuracy.toFixed(1)}%${s.earlierAccuracy !== undefined ? `, before that ${s.earlierAccuracy.toFixed(1)}%` : ""}).`,
    `Per game: ${s.blundersPerGame.toFixed(1)} blunders, ${s.mistakesPerGame.toFixed(1)} mistakes, ${s.inaccuraciesPerGame.toFixed(1)} inaccuracies, ${s.missedChancesPerGame.toFixed(1)} missed chances to punish the opponent.`,
    `Share of the advantage given away by phase: opening ${pct(s.phaseShare.opening)}, middlegame ${pct(s.phaseShare.middlegame)}, endgame ${pct(s.phaseShare.endgame)}.`
  );
  if (s.openings.length)
    lines.push(
      `Openings: ${s.openings
        .slice(0, 6)
        .map(
          (o) =>
            `${o.name} (${o.games} games, ${pct(o.score)} score, ${o.accuracy.toFixed(0)}% accuracy)`
        )
        .join("; ")}.`
    );

  // The moves the AI may name: the worst mistakes, then pattern examples.
  const moves: Record<string, ChatMove> = {};
  const idOf = new Map<string, string>();
  const moveLines: string[] = [];
  const timeOf = new Map(games.map((r) => [r.id, gameTime(r)]));
  const addMove = (r: CoachGameRecord, ply: number): string | undefined => {
    const key = `${r.id}:${ply}`;
    const known = idOf.get(key);
    if (known) return known;
    const e = r.errors?.find((x) => x.ply === ply);
    const g = gameNo.get(r.id);
    if (!e || !g) return undefined;
    const id = `M${moveLines.length + 1}`;
    idOf.set(key, id);
    moves[id] = {
      recordId: r.id,
      ply,
      label: e.label,
      opponent: r.student === "w" ? r.black : r.white,
    };
    const tags = e.tags
      .filter((t): t is MistakeTag => t in TAG_NAMES)
      .map((t) => TAG_NAMES[t].toLowerCase());
    const depth =
      e.depth === undefined
        ? ""
        : e.depth === 0
          ? "no material lost right away"
          : e.depth === 1
            ? "punished on the opponent's very next move (a one-move threat)"
            : `punished ${e.depth} opponent moves later (needed calculation)`;
    const t = timeOf.get(r.id)?.errors.find((x) => x.ply === ply);
    const time = t
      ? `thought ${Math.round(t.spent)} s (usual ${Math.round(timeOf.get(r.id)!.usual)} s) with ${mmss(t.before)} on the clock`
      : "";
    moveLines.push(
      `${id}: G${g}, ${e.label}, ${e.classification ?? "error"}, ${e.phase}, lost ${e.winLoss}% win chance${e.bestSan ? `, best was ${e.bestSan}` : ""}${[
        depth,
        tags.length ? tags.join(", ") : "",
        time,
      ]
        .filter(Boolean)
        .map((x) => `, ${x}`)
        .join("")}`
    );
    return id;
  };

  const worst = games
    .flatMap((r) => (r.errors ?? []).map((e) => ({ r, e })))
    .sort((a, b) => b.e.winLoss - a.e.winLoss)
    .slice(0, MAX_MOVES);
  for (const { r, e } of worst) addMove(r, e.ply);

  const byId = new Map(games.map((r) => [r.id, r]));
  const patterns = findPatterns(games, 5).map((pt) => {
    const ids = pt.examples
      .map((x) => byId.get(x.recordId) && addMove(byId.get(x.recordId)!, x.ply))
      .filter(Boolean);
    return `${pt.title}: ${pt.count} times in ${pt.games} games${ids.length ? ` (for example ${ids.join(", ")})` : ""}.`;
  });

  const known = games
    .flatMap((r) => r.errors ?? [])
    .filter((e) => e.depth !== undefined);
  const depthLine = known.length
    ? `How the student's ${known.length} errors (inaccuracies, mistakes and blunders) were punished: ${known.filter((e) => e.depth === 1).length} lost material on the opponent's very next move (a one-move threat they missed: not a calculation problem), ${known.filter((e) => (e.depth ?? 0) >= 2).length} lost material only 2 or more opponent moves later (calculating further would have caught these), ${known.filter((e) => e.depth === 0).length} lost no material right away.`
    : "";

  const clock = summarizeTime(games).map((c) => {
    const bullet = c.speed === "bullet";
    const rate = (a: number, b: number) =>
      b ? `${Math.round((a / b) * 100)}%` : "none";
    const verdict = timeFindings(c).map((f) => f.text);
    return [
      `${c.speed[0].toUpperCase()}${c.speed.slice(1)}, ${c.games} games with clock times, ${c.errors} mistakes in all.`,
      bullet
        ? "In bullet nearly every move is quick, so quick moves say nothing here."
        : `Quick moves (under a third of the usual time) went wrong ${rate(c.fastErrors, c.fastMoves)} of the time, the other moves ${rate(c.errors - c.fastErrors, c.moves - c.fastMoves)}. ${c.longErrors} mistakes came after a long think.`,
      `${c.lowErrors} mistakes came when low on time. ${c.losses} losses: ${c.lostOnTime} on time${bullet ? "" : `, ${c.lostWithTimeLeft} with over half the clock left`}.`,
      verdict.length
        ? `The clock card tells the student: ${verdict.join(" ")}`
        : "Too few games for the clock card to judge yet: don't judge either.",
    ].join(" ");
  });

  const gameLines = games.map((r, i) => {
    const tc = parseTimeControl(r.timeControl);
    return `G${i + 1}: ${new Date(playedAt(r)).toISOString().slice(0, 10)}, ${tc ? `${speedOf(tc)} ${r.timeControl}` : "no time control"}, played ${r.student === "w" ? "White" : "Black"}, ${r.result}, accuracy ${r.accuracy.toFixed(0)}%${r.opening ? `, ${r.opening}` : ""}.`;
  });

  const text = [
    "STATS",
    ...lines,
    "",
    "RECURRING PATTERNS",
    ...(patterns.length ? patterns : ["None seen twice yet."]),
    depthLine,
    "",
    "CLOCK",
    ...(clock.length ? clock : ["No games with clock times."]),
    "",
    `GAMES (newest first${games.length < p.records.length ? `, the latest ${games.length}` : ""})`,
    ...gameLines,
    "",
    "MISTAKES YOU MAY NAME (worst first, then pattern examples)",
    ...(moveLines.length ? moveLines : ["None."]),
  ]
    .filter((l, i, all) => l !== "" || all[i - 1] !== "")
    .join("\n");

  return { text, moves };
};

// Links for every move of a game ("M12" is the 12th half-move), from the
// moves alone: cheap enough to build once per game.
export const gameMoveLinks = (game: Chess): Record<string, ChatMove> =>
  Object.fromEntries(
    game.history({ verbose: true }).map((mv, i) => {
      const moveNumber = Number(mv.before.split(" ")[5]) || 1;
      return [
        `M${i + 1}`,
        {
          ply: i + 1,
          label: formatMoveLabel({ moveNumber, color: mv.color, san: mv.san }),
        },
      ];
    })
  );

const SHOWN: MoveClassification[] = [
  MoveClassification.Blunder,
  MoveClassification.Mistake,
  MoveClassification.Inaccuracy,
  MoveClassification.Splendid,
  MoveClassification.Perfect,
];

// Where the student's lost win chance went, as shares of the total.
const phaseShare = (
  loss: Record<"opening" | "middlegame" | "endgame", number>
) => {
  const total = loss.opening + loss.middlegame + loss.endgame;
  if (total < 1) return "The student gave away almost no win chance.";
  const share = (x: number) => `${Math.round((x / total) * 100)}%`;
  return `Of the win chance the student gave away: opening ${share(loss.opening)}, middlegame ${share(loss.middlegame)}, endgame ${share(loss.endgame)}.`;
};

const depthWords = (d: number) =>
  d === 0
    ? "no material lost right away"
    : d === 1
      ? "punished on the very next move (a one-move threat)"
      : `punished ${d} moves later (needed calculation)`;

// One game, for the chat in the review. `watching`: we don't know which side
// is the student's, so both are named by color.
export const buildGameProfile = (p: {
  game: Chess;
  gameEval: GameEval;
  student: "w" | "b";
  watching: boolean;
  currentPly?: number; // the move on the board now
}): CoachProfile => {
  const { game, gameEval, student, watching } = p;
  const report = buildGameReport(game, gameEval, student);
  const history = game.history({ verbose: true });
  const h = game.getHeaders();
  const side = (c: "w" | "b") =>
    watching
      ? c === "w"
        ? "White"
        : "Black"
      : c === student
        ? "you"
        : "opponent";
  const colorName = (c: "w" | "b") => (c === "w" ? "White" : "Black");

  // No names: the result line often has them ("X won on time"). Whole words
  // only, so a short name doesn't change other words.
  const unname = (t: string) =>
    (
      [
        [h.White, "White"],
        [h.Black, "Black"],
      ] as const
    ).reduce(
      (out, [name, color]) =>
        name && name !== "?"
          ? out.replace(
              new RegExp(
                `(?<![\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`,
                "gu"
              ),
              color
            )
          : out,
      t
    );

  const tc = parseTimeControl(h.TimeControl);
  const clocks = tc ? parseClocks(game.pgn(), history.length) : undefined;
  const times = new Map(
    clocks && tc
      ? (["w", "b"] as const).flatMap((c) =>
          moveTimes(clocks, tc, c, history[0]?.color ?? "w").map(
            (t) => [t.ply, t] as const
          )
        )
      : []
  );

  // Every move can be linked; the key ones are described below.
  const moves = gameMoveLinks(game);
  const lineOf = new Map<number, string>(); // by ply, listed in game order
  const idOf = new Map<number, string>();
  const add = (idx: number) => {
    if (idOf.has(idx)) return idOf.get(idx)!;
    const m = report.moves[idx - 1];
    if (!m) return undefined;
    // By ply, so an id means the same move whatever is on the board.
    const id = `M${idx}`;
    idOf.set(idx, id);
    const label = formatMoveLabel(m);
    const mv = history[idx - 1];
    const lineAfter = gameEval.positions[idx]?.lines?.[0];
    const isError =
      m.classification === MoveClassification.Blunder ||
      m.classification === MoveClassification.Mistake ||
      m.classification === MoveClassification.Inaccuracy;
    const depth =
      isError && lineAfter
        ? depthWords(
            punishDepth({
              fenBefore: m.fenBefore,
              uci: mv.from + mv.to + (mv.promotion ?? ""),
              lineAfter,
            })
          )
        : "";
    const reply =
      isError && lineAfter?.pv.length
        ? `engine's reply line: ${lineAfter.pv.slice(0, 5).map(moveLineUciToSan(mv.after)).join(" ")}`
        : "";
    const t = times.get(idx);
    lineOf.set(
      idx,
      [
        watching
          ? `${id}: ${label} by ${colorName(m.color)}`
          : `${id}: ${label} by ${side(m.color)} (${colorName(m.color)})`,
        m.classification ?? "unrated",
        m.phase,
        `eval ${m.evalBefore} → ${m.evalAfter}`,
        m.winLoss >= 1 ? `lost ${Math.round(m.winLoss)}% win chance` : "",
        m.bestSan && m.bestSan !== m.san
          ? `best was ${m.bestSan} (line: ${m.bestLine})`
          : "",
        depth,
        reply,
        t
          ? `thought ${Math.round(t.spent)} s with ${mmss(t.before)} on the clock`
          : "",
      ]
        .filter(Boolean)
        .join(", ")
    );
    return id;
  };

  report.moves
    .filter((m) => m.classification && SHOWN.includes(m.classification))
    .sort((a, b) => b.winLoss - a.winLoss)
    .slice(0, 30)
    .sort((a, b) => a.idx - b.idx)
    .forEach((m) => add(m.idx));
  const now = p.currentPly ? add(p.currentPly) : undefined;

  const named = (idx: number) => {
    const id = add(idx);
    return id ? `${moves[id].label} [${id}]` : "";
  };
  const missed = report.missedChances.map(
    ({ opponentMove, reply }) =>
      `After ${side(opponentMove.color)}'s ${opponentMove.classification} ${named(opponentMove.idx)}, ${side(reply.color)} played ${named(reply.idx)} instead of ${reply.bestSan ?? "the engine's move"}.`
  );

  const count = (c: "w" | "b") => {
    const k = report.counts[c];
    return `${k[MoveClassification.Blunder] ?? 0} blunders, ${k[MoveClassification.Mistake] ?? 0} mistakes, ${k[MoveClassification.Inaccuracy] ?? 0} inaccuracies`;
  };
  const elo = gameEval.estimatedElo;
  const opening = [...gameEval.positions]
    .reverse()
    .find((x) => x.opening)?.opening;

  const text = [
    "GAME",
    watching
      ? "We don't know which side the student played: talk about White and Black."
      : `The student played ${colorName(student)}.`,
    `Result: ${h.Result ?? "?"}${h.Termination ? ` (${unname(h.Termination)})` : ""}. ${history.length} half-moves.${tc ? ` Time control ${h.TimeControl} (${speedOf(tc)}).` : ""}`,
    opening ? `Opening: ${opening}.` : "",
    `Accuracy: White ${gameEval.accuracy.white.toFixed(1)}%, Black ${gameEval.accuracy.black.toFixed(1)}%.${elo ? ` Played like: White about ${Math.round(elo.white)}, Black about ${Math.round(elo.black)}.` : ""}`,
    `White: ${count("w")}. Black: ${count("b")}.`,
    watching ? "" : phaseShare(report.phaseLoss),
    now
      ? `On the board now: after ${moves[now].label} [${now}]. "This move" means this one.`
      : "On the board now: the starting position.",
    "",
    "MISSED CHANCES",
    ...(missed.length ? missed : ["None."]),
    "",
    "KEY MOVES YOU MAY NAME (in game order; evals are from White's side, M = forced mate)",
    ...(lineOf.size
      ? [...lineOf].sort(([a], [b]) => a - b).map(([, l]) => l)
      : ["None."]),
  ]
    .filter((l, i, all) => l !== "" || (all[i - 1] !== "" && i > 0))
    .join("\n");

  return { text, moves };
};

export const gameChatSystem = (profile: CoachProfile) =>
  [
    "You are a chess coach in Open Chess Coach, chatting with a student about one game they are reviewing.",
    "Below are facts from Stockfish's review of that game. They are the only truth you have.",
    "Rules:",
    "- Base every claim on these facts. You may use the engine lines given, but never invent other moves, variations or threats. If the facts don't show something, say so.",
    "- When you name one of the listed moves, write its id in square brackets right after it, like 17... Re8 [M34], so the student can jump to it. An id goes only after the move listed with it, never after a best move or another move.",
    "- Ids count half-moves from the start: a lower id came earlier in the game. Tell events in that order.",
    '- Speak to the student as "you", warmly and honestly, in simple words that fit a club player.',
    "- Keep answers under 120 words. No headings. Use **bold** for at most one key idea.",
    "",
    profile.text,
  ].join("\n");

export const GAME_SUGGESTIONS = [
  "Where did this game turn?",
  "Why is this move bad?",
  "What should I learn from this game?",
];

export const chatSystem = (profile: CoachProfile) =>
  [
    "You are the student's chess coach in Open Chess Coach, chatting with them about their own games.",
    "Below are facts from Stockfish's review of those games. They are the only truth you have.",
    "Rules:",
    "- Base every claim on these facts, with numbers. If the facts don't show something, say so plainly instead of guessing.",
    "- Never invent moves, variations or positions. Mention only the moves listed below, and when you do, write the move's id in square brackets right after it, like 23. Nc3 [M3], so the student can open it. An id goes only after the move listed with it, never after a best move.",
    "- G1, G2 and so on are labels for you only: never write them. To point to a game, link one of its moves, or give its date or opening.",
    "- On the clock, agree with what the clock card tells the student.",
    '- Speak to the student as "you", warmly and honestly, in simple words.',
    "- Keep answers under 150 words unless they ask for a plan. No headings. Use **bold** for at most one key idea.",
    "- End with one concrete thing to do: a habit, or a free exercise: the Practice page on this site (it turns the student's own mistakes into puzzles), or a Lichess puzzle theme by its exact name (Hanging piece, Fork, Pin, Skewer, Discovered attack, Mate in 2, Long puzzle, Defensive move, Endgame, Advantage).",
    "",
    profile.text,
  ].join("\n");

export type ChatPart = string | { id: string; move: ChatMove };

// The answer as text and move links. Ids the AI made up are dropped, and a
// link takes the place of the move's name written right before it.
export const splitAnswer = (
  text: string,
  moves: Record<string, ChatMove>
): ChatPart[] => {
  const parts: ChatPart[] = [];
  const re = /\s*\[((?:M\d+)(?:\s*,\s*M\d+)*)\]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    let before = text.slice(last, m.index);
    const ids = m[1].split(/\s*,\s*/).filter((id) => moves[id]);
    const label = ids.length ? moves[ids[0]].label : undefined;
    if (label && before.endsWith(label))
      before = before.slice(0, -label.length);
    parts.push(before);
    ids.forEach((id, i) => {
      if (i) parts.push(" ");
      parts.push({ id, move: moves[id] });
    });
    last = m.index! + m[0].length;
  }
  parts.push(text.slice(last));
  return parts.filter((p) => p !== "");
};

export const SUGGESTIONS = [
  "What am I doing wrong?",
  "Am I using my clock well?",
  "Am I calculating far enough?",
  "What should I practise this week?",
];
