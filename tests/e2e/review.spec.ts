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
