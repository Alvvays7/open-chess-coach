// Prompt building for the AI coach. Stockfish is the source of truth; the AI only explains.
import { LineEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { getLineEvalLabel, moveLineUciToSan } from "@/lib/chess";
import { formatMoveLabel, GameReport, ReportMove } from "@/lib/gameReport";
import { CoachGameRecord, CoachStats } from "@/lib/coachHistory";

// Every prompt asks for this: models sometimes answered in LaTeX ($c6$),
// in backticks, or as "we" ("our queen").
export const PLAIN_TEXT =
  'Write moves as plain text, like 10. Qc2 or cxb5: no LaTeX, no backticks. Talk to the student as "you": their pieces are "your" pieces, never "our".';

export const COACH_SYSTEM = [
  "You are a patient, friendly chess coach explaining a student's game.",
  "A chess engine (Stockfish) has already judged every move. Treat its evaluations, best moves and lines as ground truth.",
  "Never contradict the engine and never invent tactics, threats or variations that are not supported by the lines you are given.",
  "If you are unsure why a move is better, say what the engine line shows rather than guessing.",
  "Use simple words that fit the student's rating. Name concrete pieces and squares. No filler, no headings.",
  PLAIN_TEXT,
].join(" ");

// Real Lichess puzzle themes, for the AI to pick from: left to itself it
// made some up ("Endgame basics", "medium").
export const LICHESS_THEMES =
  "Hanging piece, Fork, Pin, Skewer, Discovered attack, Capturing defender, Mate in 2, Long puzzle, Defensive move, Advantage, Endgame, Pawn endgame, Rook endgame";

// Players' names out of a text sent to the AI ("X won on time" → "White won
// on time"). Whole words only, so a short name doesn't change other words.
export const withoutNames = (
  t: string,
  h: { White?: string; Black?: string }
): string =>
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

const CLASSIFICATION_WORDS: Record<MoveClassification, string> = {
  [MoveClassification.Opening]: "a known opening (book) move",
  [MoveClassification.Forced]: "the only legal move (forced)",
  [MoveClassification.Splendid]: "a brilliant move (often a good sacrifice)",
  [MoveClassification.Perfect]: "the only good move in the position",
  [MoveClassification.Best]: "the engine's best move",
  [MoveClassification.Excellent]: "an excellent move, nearly the best",
  [MoveClassification.Okay]: "an okay move, slightly worse than best",
  [MoveClassification.Inaccuracy]: "an inaccuracy",
  [MoveClassification.Mistake]: "a mistake",
  [MoveClassification.Blunder]: "a blunder",
};

const lineToSan = (fen: string, pv: string[], max = 6): string => {
  const toSan = moveLineUciToSan(fen);
  return pv.slice(0, max).map(toSan).join(" ");
};

export interface ExplainMoveInput {
  fenBefore: string;
  fenAfter: string;
  san: string;
  color: "w" | "b";
  moveNumber: number;
  classification?: MoveClassification;
  linesBefore: LineEval[]; // engine lines in the position before the move (best first)
  lineAfter?: LineEval; // engine's main line after the move
  bestMoveUci?: string;
  playerRating?: number;
  opening?: string;
  alreadySaid?: string; // the instant commentary shown in the bubble
}

export const buildExplainMovePrompt = (m: ExplainMoveInput): string => {
  const who = m.color === "w" ? "White" : "Black";
  const moveLabel = `${m.moveNumber}${m.color === "w" ? "." : "..."} ${m.san}`;
  const bestSan = m.bestMoveUci
    ? moveLineUciToSan(m.fenBefore)(m.bestMoveUci)
    : undefined;
  const playedBest = bestSan === m.san;

  const alternatives = m.linesBefore
    .map(
      (l, i) =>
        `  ${i + 1}. ${lineToSan(m.fenBefore, l.pv)} (eval ${getLineEvalLabel(l)})`
    )
    .join("\n");

  const verdict = m.classification
    ? CLASSIFICATION_WORDS[m.classification]
    : "not classified";

  const before = m.linesBefore[0];
  const evalBefore = before ? getLineEvalLabel(before) : "?";
  const evalAfter = m.lineAfter ? getLineEvalLabel(m.lineAfter) : "?";
  const replyLine = m.lineAfter
    ? lineToSan(m.fenAfter, m.lineAfter.pv)
    : "unknown";

  return `Student: plays ${who}${m.playerRating ? `, rated about ${m.playerRating}` : ""}.
${m.opening ? `Opening: ${m.opening}.\n` : ""}Position before the move (FEN): ${m.fenBefore}
Move played: ${moveLabel}
Engine verdict: ${verdict}.
Evaluation before → after the move: ${evalBefore} → ${evalAfter} (positive = good for White, M = forced mate).
${playedBest ? "This was the engine's top choice." : `Engine's best move instead: ${bestSan ?? "unknown"}.`}
Engine's top lines before the move:
${alternatives || "  (none)"}
Engine's expected continuation after ${m.san}: ${replyLine}

${m.alreadySaid ? `The coach already told the student: "${m.alreadySaid}"\n` : ""}
Reply in 2-3 short, friendly sentences (under 60 words), spoken directly to the student like a coach next to the board. Don't repeat what was already said. Explain ${playedBest ? "the idea behind the move" : `what ${m.san} allows or misses and the idea behind ${bestSan ?? "the engine's move"}`}, using only the lines above, and end with one simple habit to remember. No lists, no headings.`;
};

export interface GameSummaryInput {
  report: GameReport;
  student: "w" | "b";
  headers: Record<string, string | undefined>;
  accuracy: { white: number; black: number };
  gameRating?: { white: number; black: number };
  studentRating?: number;
  opening?: string;
}

const momentLine = (m: ReportMove) =>
  `- ${formatMoveLabel(m)} (${m.classification}, ${m.phase}): eval ${m.evalBefore} → ${m.evalAfter}. ` +
  `Best was ${m.bestSan ?? "?"}; engine line: ${m.bestLine || "?"}. FEN before: ${m.fenBefore}`;

export const buildGameSummaryPrompt = (g: GameSummaryInput): string => {
  const side = g.student === "w" ? "White" : "Black";
  const key = g.student === "w" ? "white" : "black";
  const opp = g.student === "w" ? "black" : "white";
  const counts = g.report.counts[g.student];
  const countText = (
    [
      [MoveClassification.Blunder, "blunders"],
      [MoveClassification.Mistake, "mistakes"],
      [MoveClassification.Inaccuracy, "inaccuracies"],
    ] as const
  )
    .map(([c, word]) => `${counts[c] ?? 0} ${word}`)
    .join(", ");
  const phase = g.report.phaseLoss;
  const missed = g.report.missedChances
    .map(
      ({ opponentMove, reply }) =>
        `- After the opponent's ${opponentMove.classification} ${formatMoveLabel(opponentMove)}, ` +
        `the student played ${formatMoveLabel(reply)} instead of ${reply.bestSan ?? "?"} (line: ${reply.bestLine || "?"}).`
    )
    .join("\n");

  return `Write a game review for a chess student. The student played ${side}${g.studentRating ? ` and is rated about ${g.studentRating}` : ""}.
Result: ${g.headers.Result ?? "?"}${g.headers.Termination ? ` (${withoutNames(g.headers.Termination, g.headers)})` : ""}.
${g.opening ? `Opening: ${g.opening}.\n` : ""}Length: ${Math.ceil(g.report.moves.length / 2)} moves.
Accuracy: student ${g.accuracy[key].toFixed(1)}%, opponent ${g.accuracy[opp].toFixed(1)}%.${g.gameRating ? ` Estimated performance: student ${Math.round(g.gameRating[key])}, opponent ${Math.round(g.gameRating[opp])}.` : ""}
Student's errors: ${countText}.
Win-% the student gave away by phase: opening ${phase.opening.toFixed(0)}, middlegame ${phase.middlegame.toFixed(0)}, endgame ${phase.endgame.toFixed(0)}.

Student's biggest errors (engine-verified, worst first):
${g.report.keyMoments.map(momentLine).join("\n") || "- none: the student made no inaccuracies or worse."}
${missed ? `\nChances the student missed after opponent errors:\n${missed}\n` : ""}
Use exactly these four bold labels, each followed by 1-3 short sentences:
**The story:** how the game went, turning points included.
**What went well:** something genuine the student did right.
**Lessons:** the 2-3 recurring causes behind the errors above (e.g. missed checks, undefended pieces), citing move numbers. You have no clock times, so say nothing about speed or rushing.
**Practice next:** ONE concrete, free exercise for this week that targets the main lesson: a Lichess puzzle theme (only these: ${LICHESS_THEMES}) or the Practice page on this site, which has the student's own mistakes as puzzles, then ready-made ones.
Under 220 words total.`;
};

export interface WeeklyPlanInput {
  stats: CoachStats;
  records: CoachGameRecord[];
  currentRating?: number;
  goalRating?: number;
  ratingSite?: string; // e.g. "Lichess rapid": both ratings are on it
}

export const buildWeeklyPlanPrompt = (p: WeeklyPlanInput): string => {
  const s = p.stats;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const moments = [...p.records]
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, 20)
    .flatMap((r) => r.moments.map((m) => ({ ...m, opening: r.opening })))
    .sort((a, b) => b.winLoss - a.winLoss)
    .slice(0, 10)
    .map(
      (m) =>
        `- ${m.label} (${m.classification}, ${m.phase}, -${m.winLoss} win%): best was ${m.bestSan ?? "?"}; line ${m.bestLine || "?"}. FEN: ${m.fenBefore}`
    )
    .join("\n");
  const openings = s.openings
    .map(
      (o) =>
        `${o.name}: ${o.games} games, score ${pct(o.score)}, accuracy ${o.accuracy.toFixed(0)}%`
    )
    .join("; ");

  return `Make a one-week training plan for a chess student.
Current rating: ${p.currentRating ?? "unknown"}. Goal rating: ${p.goalRating ?? "not set"}.${p.ratingSite && (p.currentRating || p.goalRating) ? ` (Both are ${p.ratingSite} ratings.)` : ""}
Stats from ${s.games} engine-reviewed games: ${s.wins} wins, ${s.losses} losses, ${s.draws} draws.
Average accuracy ${s.accuracy.toFixed(1)}% (last 5 games ${s.recentAccuracy.toFixed(1)}%${s.earlierAccuracy !== undefined ? `, earlier games ${s.earlierAccuracy.toFixed(1)}%` : ""}).
Per game: ${s.blundersPerGame.toFixed(1)} blunders, ${s.mistakesPerGame.toFixed(1)} mistakes, ${s.inaccuraciesPerGame.toFixed(1)} inaccuracies, ${s.missedChancesPerGame.toFixed(1)} missed chances to punish the opponent.
Where the student gives away their advantage: opening ${pct(s.phaseShare.opening)}, middlegame ${pct(s.phaseShare.middlegame)}, endgame ${pct(s.phaseShare.endgame)}.
Openings: ${openings || "unknown"}.

The student's worst recent moments (engine-verified):
${moments || "- none recorded"}

Look at the moments above to find the 1-2 recurring causes (for example: leaving pieces undefended, missing checks and captures, ignoring the opponent's threat, poor endgame technique, unfamiliar opening).
Then write, using these bold labels:
**Your main weakness:** 1-2 sentences, citing evidence from the stats/moments.
**Day 1:** ... through **Day 7:** one task per day, 15-30 minutes each, using only free resources: Lichess puzzles by theme (only these themes: ${LICHESS_THEMES}), the Practice page on this site (the student's own mistakes as puzzles, then ready-made ones), or re-reviewing their own games here. Mix practice with at least one rated game per two days.
**How to tell it's working:** one measurable target for next week (e.g. blunders per game below a number).
Keep the whole plan under 250 words.`;
};
