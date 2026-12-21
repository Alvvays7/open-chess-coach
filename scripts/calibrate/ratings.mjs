// Chess.com rapid <-> Lichess rapid, from the same table the app uses
// (src/data/ratingScale.json: ChessGoals' rating comparison).
import { readFileSync } from "node:fs";

const { columns } = JSON.parse(
  readFileSync(new URL("../../src/data/ratingScale.json", import.meta.url), "utf8")
);
const C = columns["chesscom-rapid"];
const L = columns["lichess-rapid"];

const interp = (x, xs, ys) => {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]) i++;
  const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
  return ys[i] + t * (ys[i + 1] - ys[i]);
};

export const toLichessRapid = (chessCom) => Math.round(interp(chessCom, C, L));
export const toChessComRapid = (lichess) => Math.round(interp(lichess, L, C));
