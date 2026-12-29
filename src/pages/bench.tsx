// Benchmark: runs our own review (same engine, depth and labels as the
// Review page) on games Lichess has already analysed, then compares.
// Not in the menu; open /bench. Everything runs in this browser.
import { useEngine } from "@/hooks/useEngine";
import { asset } from "@/lib/asset";
import { DEFAULT_ENGINE } from "@/constants";
import { getRecommendedWorkersNb } from "@/lib/engine/worker";
import { MoveClassification } from "@/types/enums";
import { getPositionWinPercentage } from "@/lib/engine/helpers/winPercentage";
import {
  Box,
  Button,
  LinearProgress,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { Chess } from "chess.js";
import Head from "next/head";
import { useEffect, useRef, useState } from "react";

type Judgment = "inaccuracy" | "mistake" | "blunder";
type Cat = "none" | Judgment;
const CATS: Cat[] = ["none", "inaccuracy", "mistake", "blunder"];
const CAT_NAME: Record<Cat, string> = {
  none: "Fine",
  inaccuracy: "Inaccuracy",
  mistake: "Mistake",
  blunder: "Blunder",
};

interface Side {
  rating?: number;
  accuracy: number;
  bot: boolean;
}
interface BenchGame {
  id: string;
  speed: string;
  moves: string;
  white: Side;
  black: Side;
  judgments: Record<string, Judgment>;
}
interface Brilliant {
  name: string;
  moves: string;
  plies: number[];
}
interface Dataset {
  created: string;
  games: BenchGame[];
  brilliant: Brilliant[];
}

interface GameResult {
  id: string;
  plies: {
    ply: number;
    san: string;
    lichess: Cat;
    ours: Cat;
    raw: string;
    drop?: number; // win-chance points the mover lost
  }[];
  accuracy: { white: [number, number]; black: [number, number] }; // [lichess, ours]
  seconds: number;
}
interface BrilliantResult {
  name: string;
  ply: number;
  san: string;
  ours: string;
}

const toCat = (c?: MoveClassification): Cat =>
  c === MoveClassification.Blunder
    ? "blunder"
    : c === MoveClassification.Mistake
      ? "mistake"
      : c === MoveClassification.Inaccuracy
        ? "inaccuracy"
        : "none";

const params = (sans: string) => {
  const game = new Chess();
  const history = sans
    .split(" ")
    .filter(Boolean)
    .map((san) => game.move(san));
  const fens = history.map((m) => m.before);
  fens.push(history[history.length - 1].after);
  return {
    fens,
    uciMoves: history.map((m) => m.from + m.to + (m.promotion || "")),
    sans: history.map((m) => m.san),
  };
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const serious = (c: Cat) => c === "mistake" || c === "blunder";

function summarize(results: GameResult[]) {
  const plies = results.flatMap((r) =>
    r.plies.map((p) => ({ ...p, id: r.id }))
  );
  const matrix = CATS.map((l) =>
    CATS.map((o) => plies.filter((p) => p.lichess === l && p.ours === o).length)
  );
  const lSerious = plies.filter((p) => serious(p.lichess));
  const oSerious = plies.filter((p) => serious(p.ours));
  const both = lSerious.filter((p) => serious(p.ours)).length;
  const lBlunders = plies.filter((p) => p.lichess === "blunder");
  const oBlunders = plies.filter((p) => p.ours === "blunder");
  const flagged = plies.filter(
    (p) => p.lichess !== "none" || p.ours !== "none"
  );
  const accDiffs = results.flatMap((r) => [
    Math.abs(r.accuracy.white[0] - r.accuracy.white[1]),
    Math.abs(r.accuracy.black[0] - r.accuracy.black[1]),
  ]);
  const order = (c: Cat) => CATS.indexOf(c);
  const disagreements = plies
    .filter((p) => Math.abs(order(p.lichess) - order(p.ours)) >= 2)
    .sort(
      (a, b) =>
        Math.abs(order(b.lichess) - order(b.ours)) -
        Math.abs(order(a.lichess) - order(a.ours))
    );
  // Same labels, but with Lichess's blunder line (15) instead of ours (20).
  const lBlundersWithDrop = lBlunders.filter((p) => p.drop !== undefined);
  const lichessLine = lBlundersWithDrop.length
    ? pct(
        lBlundersWithDrop.filter((p) => (p.drop ?? 0) > 15).length,
        lBlundersWithDrop.length
      )
    : undefined;
  return {
    lichessLine,
    moves: plies.length,
    matrix,
    seriousRecall: pct(both, lSerious.length),
    seriousPrecision: pct(both, oSerious.length),
    lSerious: lSerious.length,
    oSerious: oSerious.length,
    blunderCaught: pct(
      lBlunders.filter((p) => serious(p.ours)).length,
      lBlunders.length
    ),
    blunderConfirmed: pct(
      oBlunders.filter((p) => p.lichess !== "none").length,
      oBlunders.length
    ),
    lBlunders: lBlunders.length,
    oBlunders: oBlunders.length,
    withinOne: pct(
      flagged.filter((p) => Math.abs(order(p.lichess) - order(p.ours)) <= 1)
        .length,
      flagged.length
    ),
    accMean: accDiffs.reduce((a, b) => a + b, 0) / (accDiffs.length || 1),
    accWithin5: pct(accDiffs.filter((d) => d <= 5).length, accDiffs.length),
    secondsPerGame:
      results.reduce((a, r) => a + r.seconds, 0) / (results.length || 1),
    disagreements,
  };
}

function Stat({
  value,
  label,
  sub,
}: {
  value: string;
  label: string;
  sub?: string;
}) {
  return (
    <Box
      sx={{
        flex: "1 1 200px",
        p: 2,
        border: 1,
        borderColor: "divider",
        borderRadius: "12px",
      }}
    >
      <Typography fontSize="1.6rem" fontWeight={650}>
        {value}
      </Typography>
      <Typography fontSize="0.875rem">{label}</Typography>
      {sub && (
        <Typography fontSize="0.8rem" color="text.secondary">
          {sub}
        </Typography>
      )}
    </Box>
  );
}

export default function BenchPage() {
  const { engine } = useEngine(DEFAULT_ENGINE);
  const [data, setData] = useState<Dataset | null>(null);
  const [count, setCount] = useState(10);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<GameResult[]>([]);
  const [brilliant, setBrilliant] = useState<BrilliantResult[]>([]);
  const stop = useRef(false);

  useEffect(() => {
    fetch(asset("bench/dataset.json"))
      .then((r) => r.json())
      .then(setData)
      .catch(() => setStatus("Couldn't load the benchmark games."));
    const last = localStorage.getItem("bench-last");
    if (last) {
      try {
        const parsed = JSON.parse(last);
        setResults(parsed.results ?? []);
        setBrilliant(parsed.brilliant ?? []);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const evaluate = async (
    sans: string,
    ratings?: { white?: number; black?: number }
  ) => {
    if (!engine) throw new Error("Engine not ready");
    const p = params(sans);
    const gameEval = await engine.evaluateGame({
      fens: p.fens,
      uciMoves: p.uciMoves,
      depth: 18,
      multiPv: 3,
      playersRatings: ratings,
      workersNb: getRecommendedWorkersNb(),
    });
    return { gameEval, sans: p.sans };
  };

  const run = async () => {
    if (!data || !engine?.getIsReady()) return;
    stop.current = false;
    setRunning(true);
    setResults([]);
    setBrilliant([]);
    const games = data.games.slice(0, count);
    const total = games.length + data.brilliant.length;
    const out: GameResult[] = [];
    const bOut: BrilliantResult[] = [];
    try {
      for (const [i, b] of data.brilliant.entries()) {
        if (stop.current) break;
        setStatus(
          `Famous move ${i + 1} of ${data.brilliant.length}: ${b.name}`
        );
        const { gameEval, sans } = await evaluate(b.moves);
        for (const ply of b.plies) {
          bOut.push({
            name: b.name,
            ply,
            san: sans[ply - 1],
            ours: gameEval.positions[ply]?.moveClassification ?? "?",
          });
        }
        setBrilliant([...bOut]);
        setProgress(((i + 1) / total) * 100);
      }
      for (const [i, g] of games.entries()) {
        if (stop.current) break;
        setStatus(`Game ${i + 1} of ${games.length}`);
        const t0 = performance.now();
        const { gameEval, sans } = await evaluate(g.moves, {
          white: g.white.rating,
          black: g.black.rating,
        });
        out.push({
          id: g.id,
          seconds: (performance.now() - t0) / 1000,
          accuracy: {
            white: [g.white.accuracy, gameEval.accuracy.white],
            black: [g.black.accuracy, gameEval.accuracy.black],
          },
          plies: sans.map((san, k) => {
            const ply = k + 1;
            const raw = gameEval.positions[ply]?.moveClassification;
            return {
              ply,
              san,
              lichess: (g.judgments[ply] as Cat) ?? "none",
              ours: toCat(raw),
              raw: raw ?? "",
              drop:
                (getPositionWinPercentage(gameEval.positions[ply - 1]) -
                  getPositionWinPercentage(gameEval.positions[ply])) *
                (ply % 2 ? 1 : -1),
            };
          }),
        });
        setResults([...out]);
        setProgress(((data.brilliant.length + i + 1) / total) * 100);
      }
      localStorage.setItem(
        "bench-last",
        JSON.stringify({
          date: new Date().toISOString(),
          results: out,
          brilliant: bOut,
        })
      );
      setStatus(stop.current ? "Stopped." : "Done.");
    } catch (e) {
      setStatus(`Error: ${(e as Error).message}`);
    }
    setRunning(false);
  };

  const s = results.length ? summarize(results) : null;
  const brilliantOk = brilliant.filter(
    (b) => !["inaccuracy", "mistake", "blunder"].includes(b.ours)
  ).length;

  return (
    <Box sx={{ maxWidth: 1000, mx: "auto", px: 2, py: 4 }}>
      <Head>
        <title>Benchmark · ChessAlvvaysOn</title>
        <meta name="robots" content="noindex" />
      </Head>
      <Typography component="h1" variant="h4" fontWeight={650} gutterBottom>
        How accurate is the review?
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3, maxWidth: 720 }}>
        This runs our review (the same engine, depth and move labels as the
        Review page) on real games that Lichess&apos;s server has already
        analysed, and compares the two. It also checks that famous brilliant
        moves are never called mistakes. Everything runs in your browser and
        takes about a minute per game.
        {data &&
          ` Games: ${data.games.length} rated Lichess games, players about 1250-2000, fetched ${data.created}.`}
      </Typography>

      <Stack
        direction="row"
        gap={1.5}
        alignItems="center"
        flexWrap="wrap"
        sx={{ mb: 2 }}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          value={count}
          onChange={(_, v) => v && setCount(v)}
          disabled={running}
        >
          {[3, 10, 30].map((n) => (
            <ToggleButton key={n} value={n} sx={{ px: 1.5 }}>
              {n} games
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {running ? (
          <Button variant="outlined" onClick={() => (stop.current = true)}>
            Stop after this game
          </Button>
        ) : (
          <Button variant="contained" onClick={run} disabled={!data || !engine}>
            {engine ? "Run benchmark" : "Loading engine…"}
          </Button>
        )}
        <Typography
          fontSize="0.875rem"
          color="text.secondary"
          data-testid="bench-status"
        >
          {status}
        </Typography>
      </Stack>
      {running && (
        <LinearProgress variant="determinate" value={progress} sx={{ mb: 3 }} />
      )}

      {brilliant.length > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" gutterBottom>
            Famous brilliant moves: {brilliantOk} of {brilliant.length} rated
            well
          </Typography>
          <Table size="small">
            <TableBody>
              {brilliant.map((b) => (
                <TableRow key={b.name + b.ply}>
                  <TableCell>{b.name}</TableCell>
                  <TableCell>{b.san}</TableCell>
                  <TableCell sx={{ textTransform: "capitalize" }}>
                    {["inaccuracy", "mistake", "blunder"].includes(b.ours)
                      ? "✗ "
                      : "✓ "}
                    {b.ours === "splendid"
                      ? "Brilliant"
                      : b.ours === "perfect"
                        ? "Great"
                        : b.ours}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}

      {s && (
        <>
          <Typography variant="h6" gutterBottom>
            {results.length} games, {s.moves} moves
          </Typography>
          <Stack
            direction="row"
            gap={2}
            flexWrap="wrap"
            sx={{ mb: 3 }}
            data-testid="bench-stats"
          >
            <Stat
              value={`${s.seriousRecall}%`}
              label="of Lichess's mistakes and blunders, we flag too"
              sub={`${s.lSerious} moves Lichess called a mistake or blunder`}
            />
            <Stat
              value={`${s.seriousPrecision}%`}
              label="of our mistakes and blunders, Lichess agrees"
              sub={`${s.oSerious} moves we called a mistake or blunder`}
            />
            <Stat
              value={`${s.blunderCaught}%`}
              label="of Lichess's blunders we call a mistake or blunder"
              sub={`${s.oBlunders} our blunders, ${s.blunderConfirmed}% of them flagged by Lichess too${s.lichessLine !== undefined ? ` · with Lichess's 15-point line we'd catch ${s.lichessLine}%` : ""}`}
            />
            <Stat
              value={`±${s.accMean.toFixed(1)}`}
              label="accuracy points from Lichess, on average"
              sub={`${s.accWithin5}% of players within 5 points · ${s.secondsPerGame.toFixed(0)}s per game`}
            />
          </Stack>

          <Typography variant="subtitle1" gutterBottom>
            Every move: Lichess (rows) vs ours (columns). {s.withinOne}% of
            flagged moves are at most one level apart.
          </Typography>
          <Table size="small" sx={{ mb: 4, maxWidth: 560 }}>
            <TableHead>
              <TableRow>
                <TableCell />
                {CATS.map((c) => (
                  <TableCell key={c} align="right">
                    {CAT_NAME[c]}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {CATS.map((l, i) => (
                <TableRow key={l}>
                  <TableCell>{CAT_NAME[l]}</TableCell>
                  {s.matrix[i].map((n, j) => (
                    <TableCell
                      key={j}
                      align="right"
                      sx={{
                        fontWeight: i === j ? 650 : 400,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {n}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Typography
            fontSize="0.875rem"
            color="text.secondary"
            sx={{ mb: 3, mt: -2, maxWidth: 720 }}
          >
            Both use the same win-chance formula and the same lines for
            inaccuracies (a 5-point drop) and mistakes (10). For blunders we use
            a 20-point drop like chess.com; Lichess uses 15, so many Lichess
            blunders show up here as our mistakes. The rest are mostly positions
            where our depth-18 search and Lichess&apos;s deeper server search
            disagree by a pawn or so.
          </Typography>

          <Typography variant="subtitle1" gutterBottom>
            Biggest disagreements ({s.disagreements.length}, two or more levels
            apart)
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Move</TableCell>
                <TableCell>Lichess</TableCell>
                <TableCell>Ours</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {s.disagreements.slice(0, 25).map((d) => (
                <TableRow key={d.id + d.ply}>
                  <TableCell>
                    {Math.ceil(d.ply / 2)}
                    {d.ply % 2 ? ". " : "... "}
                    {d.san}
                  </TableCell>
                  <TableCell>{CAT_NAME[d.lichess]}</TableCell>
                  <TableCell sx={{ textTransform: "capitalize" }}>
                    {d.raw || "—"}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`https://lichess.org/${d.id}#${d.ply}`}
                      target="_blank"
                      rel="noreferrer"
                      color="inherit"
                    >
                      Open on Lichess
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </Box>
  );
}
