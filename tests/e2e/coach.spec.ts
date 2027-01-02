import { expect, Page, test } from "@playwright/test";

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

const openTab = (page: Page, name: string) =>
  page.getByRole("tab", { name }).click();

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
  const row = card.getByRole("button", { name: /Left a piece hanging/ });
  await expect(row).toContainText("3 times in 3 games");
  await row.click();
  await expect(card).toContainText("which of your pieces nothing protects");
  const example = card.getByRole("link", { name: "6... O-O vs Gus" }).first();
  await expect(example).toHaveAttribute("href", /\?review=[abc]&ply=12$/);
  await expect(
    card.getByRole("link", { name: /Lichess puzzles: Hanging piece/ })
  ).toHaveAttribute("href", "https://lichess.org/training/hangingPiece");
});

// Black to castle or not, with a move that was better.
const puzzleRecord = (id: string, tags: string[]) => {
  const r = record(id);
  r.errors[0] = {
    ...r.errors[0],
    tags,
    depth: 1,
    fenBefore:
      "r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 b kq - 1 6",
    goodMoves: ["a7a6"],
  } as never;
  return r;
};

test("one button starts just the puzzles for your most repeated mistake", async ({
  page,
}) => {
  await page.addInitScript(seed, [
    ...["a", "b", "c"].map((id) => puzzleRecord(id, ["hung-piece"])),
    puzzleRecord("d", ["missed-fork"]),
  ]);
  await page.goto("/coach");
  await expect(
    page.getByText(
      "Let's stop giving pieces away. You left one hanging 3 times, in 3 of your 4 games."
    )
  ).toBeVisible();
  await expect(page.getByText("so I'm not sure yet")).toBeVisible();
  await page.getByRole("link", { name: "Practice these (3)" }).click();
  await expect(page).toHaveURL(/\/practice\?focus=hung-piece$/);
  await expect(page.getByText("1 of 3")).toBeVisible();

  // With those done, the way out is back to the coach, who says when they
  // return and moves on to the rest.
  await page.evaluate(() => {
    const later = { box: 1, due: Date.now() + 3 * 864e5 };
    localStorage.setItem(
      "practice-srs",
      JSON.stringify({ "a:12": later, "b:12": later, "c:12": later })
    );
  });
  await page.reload();
  await page.getByRole("link", { name: "Back to your coach" }).click();
  await expect(page.getByText("comes back in about 3 days")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Practice my other mistakes (1)" })
  ).toBeVisible();
});

test("a question you're typing survives a look at another tab", async ({
  page,
}) => {
  await page.addInitScript(
    withAi,
    ["a", "b", "c"].map((id) => record(id))
  );
  await page.goto("/coach");
  await openTab(page, "Ask");
  const box = page.getByRole("textbox", { name: "Your question" });
  await box.fill("Why do I lose?");
  await openTab(page, "Games");
  await expect(box).toBeHidden();
  await expect(page.getByRole("row", { name: /Gus/ })).toHaveCount(3);
  await openTab(page, "Ask");
  await expect(box).toHaveValue("Why do I lose?");
});

const GEMINI = "https://generativelanguage.googleapis.com/**";
const withAi = (r: unknown[]) => {
  localStorage.setItem("coach-history", JSON.stringify(r));
  localStorage.setItem(
    "ai-coach-settings",
    JSON.stringify({
      providerId: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com",
      model: "gemini-test",
      apiKey: "test-key",
    })
  );
};
const geminiSays = (text: string) =>
  JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] });

test("without an AI key the chat explains how to get one", async ({ page }) => {
  const records = ["a", "b", "c"].map((id) => record(id));
  await page.addInitScript(seed, records);
  await page.goto("/coach");
  await openTab(page, "Ask");
  const chat = page.getByRole("region", { name: "Ask your coach" });
  await expect(
    chat.getByRole("link", { name: "Set up the AI coach" })
  ).toHaveAttribute("href", "/ai-settings");
});

test("the coach answers from your games, with the moves to open", async ({
  page,
}) => {
  const records = ["a", "b", "c"].map((id) => record(id));
  await page.addInitScript(withAi, records);
  const sent: {
    contents: { role: string; parts: { text: string }[] }[];
    systemInstruction: { parts: { text: string }[] };
  }[] = [];
  await page.route(GEMINI, async (r) => {
    sent.push(r.request().postDataJSON());
    await r.fulfill({
      contentType: "application/json",
      body: geminiSays(
        sent.length === 1
          ? "You castled into a blunder: 6... O-O [M1]. **Check threats first.**"
          : "Because the reply wins material [M99]."
      ),
    });
  });
  await page.goto("/coach");
  await openTab(page, "Ask");
  const chat = page.getByRole("region", { name: "Ask your coach" });
  await chat.getByRole("button", { name: "What am I doing wrong?" }).click();

  const answer = chat.getByTestId("coach-answer");
  await expect(answer).toContainText("You castled into a blunder:");
  await expect(answer.locator("b")).toHaveText("Check threats first.");
  await expect(
    answer.getByRole("link", { name: "6... O-O vs Gus" })
  ).toHaveAttribute("href", /\?review=[abc]&ply=12$/);

  // What was sent: the facts, but no player names.
  const system = sent[0].systemInstruction.parts[0].text;
  expect(system).toContain("MISTAKES YOU MAY NAME");
  expect(system).toMatch(
    /M1: in the \d{4}-\d\d-\d\d \w+ game as Black, 6\.\.\. O-O, blunder/
  );
  expect(system).toContain("thought 1 s (usual 30 s)");
  expect(system).not.toMatch(/Gus|Hal/);

  // A follow-up carries the conversation; a made-up move id is dropped.
  await chat.getByRole("textbox", { name: "Your question" }).fill("Why?");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(answer.nth(1)).toHaveText("Because the reply wins material.");
  expect(sent[1].contents.map((c) => c.role)).toEqual([
    "user",
    "model",
    "user",
  ]);

  await chat.getByRole("button", { name: "New chat" }).click();
  await expect(answer).toHaveCount(0);
});

test("when the AI fails, the chat says so and keeps the question", async ({
  page,
}) => {
  const records = ["a", "b", "c"].map((id) => record(id));
  await page.addInitScript(withAi, records);
  await page.route(GEMINI, (r) =>
    r.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: { message: "API key not valid" } }),
    })
  );
  await page.goto("/coach");
  await openTab(page, "Ask");
  const chat = page.getByRole("region", { name: "Ask your coach" });
  const box = chat.getByRole("textbox", { name: "Your question" });
  await box.fill("Am I improving?");
  await box.press("Enter");
  await expect(chat.getByRole("alert")).toContainText(
    "The AI didn't answer: Your API key wasn't accepted"
  );
  await expect(box).toHaveValue("Am I improving?");
});

test("the Openings page sums up your games and leads to practice", async ({
  page,
}) => {
  const slip = {
    ...record("x").errors[0],
    ply: 9,
    label: "5. Nxf7",
    san: "Nxf7",
    bestSan: "Bxf7+",
    fenBefore:
      "r1bqkb1r/ppp2ppp/2n2n2/3pp1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5",
    color: "w",
    goodMoves: ["c4f7"],
    tags: ["opening"],
  };
  const games = ["a", "b"].map((id) => ({
    ...record(id),
    student: "w",
    result: "win",
    opening: "Italian Game: Two Knights Defense",
    errors: [slip],
  }));
  await page.addInitScript(seed, games);
  await page.goto("/openings");
  await expect(
    page.getByText("In the Italian Game, you've played 5. Nxf7 twice.")
  ).toBeVisible();
  await page.getByRole("button", { name: /Italian Game.*won 2/ }).click();
  await expect(
    page.getByRole("link", { name: "See it in the game" }).first()
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Practice my opening mistakes (2)" })
    .click();
  await expect(page).toHaveURL(/practice\?focus=opening/);
});

test("the coach starts with how your week went", async ({ page }) => {
  const played = (i: number, daysAgo: number, blunders: number) => {
    const day = new Date(Date.now() - daysAgo * 864e5)
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, ".");
    return {
      ...record(`g${i}`),
      black: `Hal${i}`,
      blunders,
      errors: [],
      pgn: `[White "Gus"]\n[Black "Hal${i}"]\n[UTCDate "${day}"]\n[UTCTime "12:00:00"]\n\n1. e4 *`,
    };
  };
  await page.addInitScript(
    seed,
    [2, 3, 4]
      .map((d, i) => played(i, d, i ? 0 : 1))
      .concat([9, 10, 11].map((d, i) => played(i + 3, d, 2)))
  );
  await page.goto("/coach");
  await expect(
    page.getByText(
      "You blundered once this past week, down from 6 times the week before. Nice work!"
    )
  ).toBeVisible();
});
