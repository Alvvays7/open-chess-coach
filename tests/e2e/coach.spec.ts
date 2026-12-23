import { expect, test } from "@playwright/test";

// Ten moves each in a 10+0 game. The student (Black) thinks 30 s a move,
// but blundered on move 6 in `blunderTime` seconds (1 s unless given).
const SAN =
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O h3 h6 Re1 a6 a4 Ba7 Nbd2 Re8".split(
    " "
  );
const clk = (s: number) =>
  `{[%clk 0:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}]}`;
const pgn = (clocks: boolean, blunderTime: number) => {
  const left = { w: 600, b: 600 };
  const moves = SAN.map((san, i) => {
    const c = i % 2 ? "b" : "w";
    if (i >= 2) left[c] -= c === "w" ? 20 : i + 1 === 12 ? blunderTime : 30;
    return `${i % 2 ? "" : `${i / 2 + 1}. `}${san}${clocks ? ` ${clk(left[c])}` : ""}`;
  });
  return `[White "Gus"]\n[Black "Hal"]\n[Result "1-0"]\n[TimeControl "600"]\n\n${moves.join(" ")} 1-0`;
};
const record = (id: string, clocks = true, blunderTime = 1) => ({
  id,
  savedAt: Date.now(),
  white: "Gus",
  black: "Hal",
  student: "b",
  result: "loss",
  timeControl: "600",
  accuracy: 70,
  opponentAccuracy: 80,
  movesCount: SAN.length,
  blunders: 1,
  mistakes: 0,
  inaccuracies: 0,
  missedChances: 0,
  phaseLoss: { opening: 30, middlegame: 0, endgame: 0 },
  moments: [],
  errors: [
    {
      ply: 12,
      label: "6... O-O",
      san: "O-O",
      fenBefore: "",
      color: "b",
      classification: "blunder",
      phase: "opening",
      goodMoves: [],
      tags: [],
      winLoss: 30,
    },
  ],
  pgn: pgn(clocks, blunderTime),
  confirmed: true,
});

const seed = (r: unknown[]) =>
  localStorage.setItem("coach-history", JSON.stringify(r));

test("the coach reads your clock: quick moves that went wrong", async ({
  page,
}) => {
  const records = ["a", "b", "c"].map((id) => record(id));
  await page.addInitScript(seed, records);
  await page.goto("/coach");
  const card = page.getByRole("region", { name: "How you use your clock" });
  await expect(card).toContainText(
    "3 of your 3 mistakes came on moves you played quickly"
  );
  await expect(card).toContainText("From 3 of your games with clock times.");
});

test("the clock card waits for 3 games, and skips games without times", async ({
  page,
}) => {
  const records = [record("a"), record("b", false), record("c", false)];
  await page.addInitScript(seed, records);
  await page.goto("/coach");
  const card = page.getByRole("region", { name: "How you use your clock" });
  await expect(card).toContainText("Rapid · 1 game");
  await expect(card).toContainText("After 3 rapid games, I'll tell you");
  await expect(card).toContainText("From 1 of your games with clock times.");
});

test("the coach spots mistakes made after a long think", async ({ page }) => {
  // 2 minutes on the blunder: four times the usual 30 s.
  const records = ["a", "b", "c"].map((id) => record(id, true, 120));
  await page.addInitScript(seed, records);
  await page.goto("/coach");
  const card = page.getByRole("region", { name: "How you use your clock" });
  await expect(card).toContainText(
    "3 of your 3 mistakes came after you'd thought for over a minute"
  );
  await expect(card).not.toContainText("played quickly");
});

test("the coach lists what keeps costing you points, with the moves", async ({
  page,
}) => {
  const records = ["a", "b", "c"].map((id) => {
    const r = record(id);
    r.errors[0] = { ...r.errors[0], tags: ["hung-piece"], depth: 1 } as never;
    return r;
  });
  await page.addInitScript(seed, records);
  await page.goto("/coach");
  const card = page.getByRole("region", {
    name: "What keeps costing you points",
  });
  await expect(card).toContainText("Left a piece hanging · 3 times in 3 games");
  await expect(card).toContainText("which of your pieces nothing protects");
  const example = card.getByRole("link", { name: "6... O-O vs Gus" }).first();
  await expect(example).toHaveAttribute("href", /\?review=[abc]&ply=12$/);
  await expect(
    card.getByRole("link", { name: /Lichess puzzles: Hanging piece/ })
  ).toHaveAttribute("href", "https://lichess.org/training/hangingPiece");
});
