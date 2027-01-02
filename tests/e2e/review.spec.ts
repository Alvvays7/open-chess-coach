import { expect, test } from "@playwright/test";
import { coach, fastEngine, more, review, SUMMARY, TRAP } from "./helpers";

test.beforeEach(({ page }) => fastEngine(page));

test("a pasted game: neutral until you pick a side, then about you", async ({
  page,
}) => {
  await review(page, TRAP);
  await expect(coach(page)).toContainText("Hal won by checkmate");
  await expect(coach(page)).toContainText("Did you play this game?");
  await expect(coach(page)).not.toContainText(/You (won|lost)/);

  // The share card waits for a side too: it shows both players.
  await more(page, "Share this game");
  await expect(page.getByRole("dialog")).toContainText("Share this game");
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "I'm Hal" }).click();
  await expect(coach(page)).toContainText(/You won/);

  // It now counts on the Coach page, dated Today.
  await page.goto("/coach");
  await page.getByRole("tab", { name: "Games" }).click();
  await expect(page.getByRole("row", { name: /Gus/ }).first()).toContainText(
    "Today"
  );
});

test("refresh keeps the game and the move you were on", async ({ page }) => {
  await review(page, TRAP);
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await expect(coach(page)).toContainText("Nxf7");
  await page.reload();
  await expect(coach(page)).toContainText("Nxf7", { timeout: 60_000 });
});

test("'Don't count it' sticks for a game under your name", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  await review(page, TRAP);
  await more(page, "Don't count it");
  await page.reload();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
  await expect(page.getByRole("button", { name: "I'm Gus" })).toBeVisible();
  const counted = await page.evaluate(
    () => JSON.parse(localStorage.getItem("coach-history") ?? "[]").length
  );
  expect(counted).toBe(0);
});

test("a saved game asks before it's deleted", async ({ page }) => {
  await review(page, TRAP);
  await more(page, "Save game");
  await expect(page).toHaveURL(/gameId=/);
  await page.goto("/database");
  const row = page.getByRole("link", { name: /Gus vs Hal/ });
  await expect(row).toBeVisible();
  const askToDelete = async () => {
    await page.getByRole("button", { name: "More for Gus vs Hal" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
  };

  page.once("dialog", (d) => d.dismiss());
  await askToDelete();
  await expect(row).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await askToDelete();
  await expect(row).toHaveCount(0);
  await expect(page.getByText("No saved games yet")).toBeVisible();
});

test("a game added on the Saved page opens from its row", async ({ page }) => {
  await page.goto("/database");
  await page.getByRole("button", { name: "Add a game" }).click();
  const box = page.getByRole("dialog", { name: "Add a game" });
  // A mistake is explained right there, and nothing is saved.
  await box.getByPlaceholder(/Paste your PGN/).fill("not a game");
  await box.getByRole("button", { name: "Save this game" }).click();
  await expect(box.getByRole("alert")).toBeVisible();
  await box.getByPlaceholder(/Paste your PGN/).fill(TRAP);
  await box.getByRole("button", { name: "Save this game" }).click();
  await expect(box).toBeHidden();

  await page.getByRole("link", { name: /Gus vs Hal/ }).click();
  await expect(
    page.getByRole("heading", { name: "Game review" })
  ).toBeAttached();
  await expect(page.getByText("Hal", { exact: true }).first()).toBeVisible();
  await expect(coach(page)).toContainText(/\w/, { timeout: 60_000 });
});

test("another game can be pasted from the review", async ({ page }) => {
  await review(page, TRAP);
  await more(page, "Review another game");
  const box = page.getByRole("dialog", { name: "Review another game" });
  await expect(box.getByLabel("Chess.com username")).toBeVisible();
  await box.getByRole("button", { name: "Paste a game" }).click();
  await box
    .getByPlaceholder(/Paste your PGN/)
    .fill('[White "Ann"]\n[Black "Bob"]\n\n1. d4 d5 2. c4 e6 *');
  await box.getByRole("button", { name: "Review my game" }).click();
  await expect(box).toBeHidden();
  await expect(page.getByText("Ann").first()).toBeVisible();
});

test("a 2000+ player gets advanced comments and the deeper-check tip", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("roadmap-rating", "2150");
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]));
  });
  await review(page, TRAP);
  await expect(
    page.getByRole("button", { name: "Analyze deeper" })
  ).toBeVisible();
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await expect(coach(page)).toContainText("Best line: 5.");
  await expect(coach(page)).toContainText(/Eval [+-]/);

  await page.getByRole("button", { name: "Not now" }).click();
  await page.reload();
  await expect(coach(page)).toContainText("Best line", { timeout: 60_000 });
  await expect(
    page.getByRole("button", { name: "Analyze deeper" })
  ).toHaveCount(0);
});

test("the engine lines have their own tab, and it's remembered", async ({
  page,
}) => {
  await review(page, TRAP);
  const tab = (name: string) => page.getByRole("tab", { name });
  await expect(tab("Moves")).toHaveAttribute("aria-selected", "true");
  await tab("Engine").click();
  await expect(page.getByRole("tabpanel", { name: "Engine" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Moves" })).toBeHidden();
  await page.reload();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
  await expect(tab("Engine")).toHaveAttribute("aria-selected", "true");
});

test("one main button walks the game, and Back goes back", async ({ page }) => {
  await review(page, TRAP);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Start review").click();
  await expect(coach(page)).toContainText("e4");
  await button("Next").click();
  await expect(coach(page)).toContainText("e5");
  await button("Back").click();
  await expect(coach(page)).toContainText("e4");
  // Two sizes of the page, but one key press is still one move.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(coach(page)).toContainText("e5");

  await more(page, "End of the game");
  await expect(button("Next")).toHaveCount(0);
  await button("Back to summary").click();
  await expect(coach(page)).toContainText(SUMMARY);

  await more(page, "Engine settings");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("the board never moves, and the coach's words clear the buttons", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  await review(page, TRAP);
  const top = async () =>
    (await page.locator('[data-square="a8"]').boundingBox())!.y;
  const start = await top();
  // Beside the board, the tabs stay put from one move to the next too.
  const beside = page.viewportSize()!.width >= 900;
  const tabs = async () =>
    (await page.getByRole("tablist").first().boundingBox())!.y;
  let tabsAt: number | undefined;
  for (let ply = 0; ply <= 14; ply++) {
    expect(await top()).toBe(start);
    if (beside && ply > 0) expect(await tabs()).toBe((tabsAt ??= await tabs()));
    const words = (await coach(page).boundingBox())!;
    const row = (await page
      .getByRole("button", { name: "More", exact: true })
      .boundingBox())!;
    expect(words.y + words.height).toBeLessThanOrEqual(row.y);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
  }
});

test("ask about this game: answers stream in, and moves jump the board", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "ai-coach-settings",
      JSON.stringify({
        providerId: "gemini",
        baseUrl: "https://generativelanguage.googleapis.com",
        model: "gemini-test",
        apiKey: "test-key",
      })
    )
  );
  const sent: { url: string; system: string }[] = [];
  await page.route("https://generativelanguage.googleapis.com/**", (r) => {
    const body = r.request().postDataJSON();
    sent.push({
      url: r.request().url(),
      system: body.systemInstruction.parts[0].text,
    });
    const part = (text: string) =>
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`;
    return r.fulfill({
      contentType: "text/event-stream",
      body:
        part("It turned at 5. Nxf7 [M9], ") +
        part("**greed**: the queen comes in."),
    });
  });
  await review(page, TRAP);

  await page.getByRole("tab", { name: "Ask" }).click();
  const chat = page.getByRole("region", { name: "Ask about this game" });
  await chat.getByRole("button", { name: "Where did this game turn?" }).click();

  const answer = chat.getByTestId("coach-answer");
  await expect(answer).toHaveText(
    /It turned at\s*5\. Nxf7\s*, greed: the queen comes in\./
  );
  expect(sent[0].url).toMatch(/:streamGenerateContent\?alt=sse$/);
  expect(sent[0].system).toMatch(/^M9: 5\. Nxf7 by White/m);
  expect(sent[0].system).not.toMatch(/Gus|Hal/);

  await answer.getByRole("button", { name: "5. Nxf7" }).click();
  await expect(coach(page)).toContainText("Nxf7");
});

test("ask about this game: Stop and a dropped connection keep what was written; errors give the question back", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "ai-coach-settings",
      JSON.stringify({
        providerId: "gemini",
        baseUrl: "https://generativelanguage.googleapis.com",
        model: "gemini-test",
        apiKey: "test-key",
      })
    );
    // The first answer stops halfway and waits; the second loses its
    // connection halfway; the third is refused.
    let calls = 0;
    const real = window.fetch;
    window.fetch = async (url, init) => {
      if (!String(url).includes("generativelanguage")) return real(url, init);
      calls++;
      if (calls === 2)
        return new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(
                new TextEncoder().encode(
                  `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Then the queen" }] } }] })}\n\n`
                )
              );
              setTimeout(() => c.error(new TypeError("network error")), 300);
            },
          }),
          { headers: { "content-type": "text/event-stream" } }
        );
      if (calls > 2)
        return new Response(
          JSON.stringify({ error: { message: "API key not valid" } }),
          { status: 400 }
        );
      const signal = init?.signal;
      const part = `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "White grabbed a pawn and" }] } }] })}\n\n`;
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new TextEncoder().encode(part));
            signal?.addEventListener("abort", () =>
              c.error(new DOMException("aborted", "AbortError"))
            );
          },
        }),
        { headers: { "content-type": "text/event-stream" } }
      );
    };
  });
  await review(page, TRAP);
  await page.getByRole("tab", { name: "Ask" }).click();
  const chat = page.getByRole("region", { name: "Ask about this game" });
  await chat.getByRole("button", { name: "Where did this game turn?" }).click();

  const answer = chat.getByTestId("coach-answer");
  await expect(answer).toHaveText("White grabbed a pawn and");
  await chat.getByRole("button", { name: "Stop" }).click();
  await expect(answer).toHaveText("White grabbed a pawn and …");
  await expect(chat.getByRole("button", { name: "Stop" })).toHaveCount(0);

  const box = chat.getByRole("textbox", { name: "Your question" });
  await box.fill("And then?");
  await box.press("Enter");
  // The connection drops: what came in stays, and the reason is given.
  await expect(answer.nth(1)).toHaveText("Then the queen …");
  await expect(chat.getByRole("alert")).toContainText(
    "The answer stopped partway: The connection dropped while the AI was answering."
  );

  await box.fill("Last one?");
  await box.press("Enter");
  await expect(chat.getByRole("alert")).toContainText(
    "The AI didn't answer: Your API key wasn't accepted"
  );
  await expect(box).toHaveValue("Last one?");
  await expect(answer).toHaveCount(2);
});

test("Show why plays the line out, and Retry judges the move you try", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  await review(page, TRAP);
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await expect(coach(page)).toContainText("Nxf7");

  // Show why: the engine's line plays by itself to the end.
  await page.getByRole("button", { name: "Show why" }).click();
  await expect(coach(page)).toContainText("Why Nxf7 is");
  await expect(
    page.getByRole("button", { name: "Replay the line" })
  ).toBeVisible({ timeout: 30_000 });
  // The way back stays in sight above the button row.
  const back = (await page
    .getByRole("button", { name: "Back to game" })
    .boundingBox())!;
  const row = (await page
    .getByRole("button", { name: "More", exact: true })
    .boundingBox())!;
  expect(back.y + back.height).toBeLessThanOrEqual(row.y);
  await page.getByRole("button", { name: "Back to game" }).click();
  await expect(coach(page)).toContainText("Nxf7");

  // Retry: the same blunder again is wrong, and the position goes back.
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(coach(page)).toContainText("Your turn");
  await page.locator('[data-square="e5"]').click();
  await page.locator('[data-square="f7"]').click();
  await expect(coach(page)).toContainText("Not quite. Try again.");
  await expect(page.locator('[data-square="e5"] [data-piece]')).toHaveCount(1);

  // Show answer plays the best move's line.
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(coach(page)).toContainText("was the best move");
});

test("the best move is named for both sides, and Why? says why", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  await review(page, TRAP);
  const row = page.getByTestId("best-move");
  const why = page.getByRole("button", { name: "Why?" });
  await expect(row).toHaveCount(1);
  await expect(row).toBeHidden(); // no move on the board yet

  // A White move that wasn't the best one.
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await expect(row).toContainText("Best move");
  await expect(row).toContainText("xf7+");
  await expect(row).not.toContainText("played");

  // Why? gives the reason, plays the line, and leads back to the same move.
  await why.click();
  await expect(coach(page)).toContainText("was the best move");
  await expect(coach(page)).toContainText(/It |Unlike |After /);
  await expect(row).toBeHidden();
  await page.getByRole("button", { name: "Back to game" }).click();
  await expect(coach(page)).toContainText("Nxf7");
  await expect(row).toContainText("xf7+");

  // Retry and its answer: the row doesn't give anything away.
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(coach(page)).toContainText("Your turn");
  await expect(row).toBeHidden();
  await page.getByRole("button", { name: "Back to game" }).click();

  // A Black move that was the best one.
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect(row).toContainText("played");
  await why.click();
  await expect(coach(page)).toContainText("was Black's best move");
  await expect(coach(page)).toContainText("It's checkmate.");
});

test("a pasted game you played as Black has Black at the bottom", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", '["Gus"]')
  );
  await review(
    page,
    '[White "Hal"]\n[Black "Gus"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
  );
  const top = await page.locator('[data-square="e1"]').boundingBox();
  const bottom = await page.locator('[data-square="e8"]').boundingBox();
  expect(bottom!.y).toBeGreaterThan(top!.y);
});
