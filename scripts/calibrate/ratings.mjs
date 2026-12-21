// Chess.com rapid <-> Lichess rapid, from ChessGoals' rating comparison
// (about 20,000 players, updated July 2026; both sites mapped through
// chess.com blitz). Below 815 chess.com the line is extended at the same
// slope; treat that end as rougher.
// https://www.chessgoals.com/rating-comparison/
export const PAIRS = [
  // [chess.com rapid, Lichess rapid]
  [815, 1290], [905, 1360], [995, 1425], [1085, 1490], [1170, 1555],
  [1255, 1615], [1340, 1680], [1420, 1740], [1500, 1795], [1580, 1850],
  [1655, 1905], [1730, 1960], [1800, 2015], [1870, 2065], [1935, 2115],
  [1995, 2165], [2055, 2215], [2110, 2260], [2165, 2310], [2215, 2355],
  [2260, 2400], [2300, 2445],
];

const interp = (x, xs, ys) => {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]) i++;
  const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
  return ys[i] + t * (ys[i + 1] - ys[i]);
};
const C = PAIRS.map((p) => p[0]);
const L = PAIRS.map((p) => p[1]);

export const toLichessRapid = (chessCom) => Math.round(interp(chessCom, C, L));
export const toChessComRapid = (lichess) => Math.round(interp(lichess, L, C));
