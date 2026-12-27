// Turns Chesskit's engine evaluation into coach-friendly facts: per-move losses,
// key moments, missed chances and phase breakdown. Pure functions, no AI involved.
import { Chess } from "chess.js";
import { GameEval, PositionEval } from "@/types/eval";
import { MoveClassification } from "@/types/enums";
import { getPositionWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { getLineEvalLabel, moveLineUciToSan } from "@/lib/chess";
import { moveNumber } from "@/lib/boardFacts";

export type Phase = "opening" | "middlegame" | "endgame";

export interface ReportMove {
  idx: number; // position index after this move (1-based ply) — pass to goToMove
  moveNumber: number;
  color: "w" | "b";
  san: string;
  fenBefore: string;
  classification?: MoveClassification;
  winLoss: number; // win-% points the mover lost with this move (0..100)
  evalBefore: string;
  evalAfter: string;
  bestSan?: string;
  bestLine: string;
  phase: Phase;
}

export interface GameReport {
  moves: ReportMove[];
  keyMoments: ReportMove[]; // the student's biggest errors, worst first
  missedChances: { opponentMove: ReportMove; reply: ReportMove }[];
  phaseLoss: Record<Phase, number>; // student's total win-% lost per phase
  counts: Record<"w" | "b", Partial<Record<MoveClassification, number>>>;
}

const ERRORS = [
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];
const BIG_ERRORS = [MoveClassification.Mistake, MoveClassification.Blunder];

// White's win % for a position, robust to terminal positions without engine lines.
const whiteWin = (pos: PositionEval | undefined, fen: string): number => {
  try {
    if (pos?.lines?.length) return getPositionWinPercentage(pos);
  } catch {
    /* fall through */
  }
  const c = new Chess(fen);
  if (c.isCheckmate()) return c.turn() === "w" ? 0 : 100;
  return 50;
};

export const getPhase = (ply: number, fen: string, isBook: boolean): Phase => {
  if (isBook || ply <= 16) return "opening";
  const pieces = fen
    .split(" ")[0]
    .replace(/[^a-zA-Z]/g, "")
    .replace(/[kKpP]/g, "").length;
  return pieces <= 6 ? "endgame" : "middlegame";
};

export const buildGameReport = (
  game: Chess,
  gameEval: GameEval,
  student: "w" | "b"
): GameReport => {
  const history = game.history({ verbose: true });
  const { positions } = gameEval;

  const moves: ReportMove[] = history.map((m, i) => {
    const before = positions[i];
    const after = positions[i + 1];
    const sign = m.color === "w" ? 1 : -1;
    const loss = Math.max(
      0,
      sign * (whiteWin(before, m.before) - whiteWin(after, m.after))
    );
    const classification = after?.moveClassification;
    const best = before?.bestMove ?? before?.lines?.[0]?.pv?.[0];
    const bestPv = before?.lines?.[0]?.pv ?? [];
    const toSan = moveLineUciToSan(m.before);
    return {
      idx: i + 1,
      moveNumber: moveNumber(m),
      color: m.color,
      san: m.san,
      fenBefore: m.before,
      classification,
      winLoss: loss,
      evalBefore: before?.lines?.[0] ? getLineEvalLabel(before.lines[0]) : "?",
      evalAfter: after?.lines?.[0] ? getLineEvalLabel(after.lines[0]) : "?",
      bestSan: best ? moveLineUciToSan(m.before)(best) : undefined,
      bestLine: bestPv.slice(0, 6).map(toSan).join(" "),
      phase: getPhase(
        i + 1,
        m.before,
        classification === MoveClassification.Opening
      ),
    };
  });

  const mine = moves.filter((m) => m.color === student);

  const keyMoments = mine
    .filter((m) => m.classification && ERRORS.includes(m.classification))
    .sort((a, b) => b.winLoss - a.winLoss)
    .slice(0, 5);

  // Opponent erred, and the student's reply let the chance slip.
  const missedChances = moves
    .map((m, i) => ({ opponentMove: m, reply: moves[i + 1] }))
    .filter(
      ({ opponentMove, reply }) =>
        opponentMove.color !== student &&
        opponentMove.classification &&
        BIG_ERRORS.includes(opponentMove.classification) &&
        reply &&
        reply.winLoss >= 10
    )
    .slice(0, 3);

  const phaseLoss: Record<Phase, number> = {
    opening: 0,
    middlegame: 0,
    endgame: 0,
  };
  for (const m of mine) phaseLoss[m.phase] += m.winLoss;

  const counts: GameReport["counts"] = { w: {}, b: {} };
  for (const m of moves) {
    if (!m.classification) continue;
    counts[m.color][m.classification] =
      (counts[m.color][m.classification] ?? 0) + 1;
  }

  return { moves, keyMoments, missedChances, phaseLoss, counts };
};

export const formatMoveLabel = (
  m: Pick<ReportMove, "moveNumber" | "color" | "san">
) => `${m.moveNumber}${m.color === "w" ? "." : "..."} ${m.san}`;
