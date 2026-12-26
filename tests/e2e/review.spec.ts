import { expect, test } from "@playwright/test";
import { coach, fastEngine, review, SUMMARY, TRAP } from "./helpers";

test.beforeEach(({ page }) => fastEngine(page));

test("a pasted game: neutral until you pick a side, then about you", async ({
  page,
}) => {
  await review(page, TRAP);
  await expect(coach(page)).toContainText("Hal won by checkmate");
  await expect(coach(page)).toContainText("Did you play this game?");
  await expect(coach(page)).not.toContainText(/You (won|lost)/);

  // The share card waits for a side too: it shows both players.
  await page.getByRole("button", { name: "Share this game" }).click();
  await expect(page.getByRole("dialog")).toContainText("Share this game");
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "I'm Hal" }).click();
  await expect(coach(page)).toContainText(/You won/);

  // It now counts on the Coach page, dated Today.
  await page.goto("/coach");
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
  await page.getByRole("button", { name: "Don't count it" }).click();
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
  await page.getByRole("button", { name: "Save game" }).click();
  await expect(page).toHaveURL(/gameId=/);
  await page.goto("/database");
  const row = page.getByRole("row", { name: /Gus vs Hal/ });
  await expect(row).toBeVisible();

  page.once("dialog", (d) => d.dismiss());
  await row.getByRole("menuitem", { name: "Delete" }).click();
  await expect(row).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await row.getByRole("menuitem", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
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

test("engine lines start folded, open on a click, and remember it", async ({
  page,
}) => {
  await review(page, TRAP);
  const toggle = page.getByRole("button", { name: /^Engine lines/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
  await expect(
    page.getByRole("button", { name: /^Engine lines/ })
  ).toHaveAttribute("aria-expanded", "true");
});

test("on a phone the settings sit in the toolbar, not over the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await review(page, TRAP);
  await expect(page.locator(".MuiFab-root")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Engine settings" })
  ).toBeVisible();
  // Two toolbars on a phone, but one key press is still one move.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(coach(page)).toContainText("e5");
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

  const toggle = page.getByRole("button", { name: "Ask about this game" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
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
  await page.getByRole("button", { name: "Ask about this game" }).click();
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
