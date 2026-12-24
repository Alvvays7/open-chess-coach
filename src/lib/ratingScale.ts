// The Roadmap's stages are in Chess.com rapid ratings. Ratings from other
// sites and speeds are converted with ChessGoals' comparison of the same
// players on each (data/ratingScale.json), so a Lichess 1500 isn't treated
// like a Chess.com 1500. Past either end of the table the nearest segment is
// extended; those ends are rougher.
import table from "@/data/ratingScale.json";

export type RatingPool =
  | "chesscom-rapid"
  | "chesscom-blitz"
  | "chesscom-bullet"
  | "lichess-rapid"
  | "lichess-blitz"
  | "lichess-classical"
  | "lichess-bullet";

export const ROADMAP_POOL: RatingPool = "chesscom-rapid";

export const POOL_LABELS: Record<RatingPool, string> = {
  "chesscom-rapid": "Chess.com rapid",
  "chesscom-blitz": "Chess.com blitz",
  "chesscom-bullet": "Chess.com bullet",
  "lichess-rapid": "Lichess rapid",
  "lichess-blitz": "Lichess blitz",
  "lichess-classical": "Lichess classical",
  "lichess-bullet": "Lichess bullet",
};

const columns = table.columns as Record<RatingPool, number[]>;

const interp = (x: number, xs: number[], ys: number[]) => {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]) i++;
  const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
  return ys[i] + t * (ys[i + 1] - ys[i]);
};

export const convertRating = (
  rating: number,
  from: RatingPool,
  to: RatingPool = ROADMAP_POOL
): number => {
  if (from === to) return rating;
  return Math.max(100, Math.round(interp(rating, columns[from], columns[to])));
};

// Lichess UltraBullet (under 30 seconds a game, like 15+0): its own rating,
// and no table to convert it, so it says nothing about the student's level.
export const isUltraBullet = (
  site: string | undefined,
  timeControl: string | undefined
): boolean => {
  if (!/lichess\.org/i.test(site ?? "") || !timeControl) return false;
  const [base, inc] = timeControl.split("+").map(Number);
  return Number.isFinite(base) && base + 40 * (inc || 0) < 30;
};

// A game's pool, from its PGN headers. Unknown sites (a pasted game, a game
// played here) count as Chess.com, the Roadmap's own scale.
export const poolForGame = (
  site: string | undefined,
  timeControl: string | undefined
): RatingPool => {
  const lichess = /lichess\.org/i.test(site ?? "");
  const [base, inc] = (timeControl ?? "").split("+").map(Number);
  // Daily ("1/86400") or unknown time control: treat as rapid.
  const seconds =
    timeControl && Number.isFinite(base) && !timeControl.includes("/")
      ? base + 40 * (Number.isFinite(inc) ? inc : 0)
      : undefined;
  if (lichess) {
    if (seconds === undefined) return "lichess-rapid";
    if (seconds < 180) return "lichess-bullet";
    if (seconds < 480) return "lichess-blitz";
    if (seconds < 1500) return "lichess-rapid";
    return "lichess-classical";
  }
  if (seconds === undefined) return "chesscom-rapid";
  if (seconds < 180) return "chesscom-bullet";
  if (seconds < 600) return "chesscom-blitz";
  return "chesscom-rapid";
};

// A game's rating on the Roadmap's scale; none for UltraBullet.
export const roadmapRating = (
  rating: number,
  site: string | undefined,
  timeControl: string | undefined
): number | undefined =>
  isUltraBullet(site, timeControl)
    ? undefined
    : convertRating(rating, poolForGame(site, timeControl));
