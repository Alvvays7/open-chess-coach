import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine, review } from "./helpers";

// A game that stops one move before its end. The player finishes it on the
// review board, past the game's last move, where no review has been before.
const from = (fen: string, move: string) => `[White "Gus"]
[Black "Hal"]
[SetUp "1"]
[FEN "${fen}"]
[Result "*"]

${move} *`;

const play = async (page: Page, a: string, b: string) => {
  await page.locator(`[data-square="${a}"]`).click();
  await page.locator(`[data-square="${b}"]`).click();
};

const atTheEnd = async (page: Page, pgn: string) => {
  await fastEngine(page);
  await review(page, pgn);
  await page.keyboard.press("ArrowUp");
  await expect(
    page.getByRole("button", { name: "Back to summary" })
  ).toBeVisible();
  // The board ignores a tap while a piece is still sliding (0.2 s).
  await page.waitForTimeout(400);
};

const bar = (page: Page) => page.getByTestId("evaluation-bar");

test("a checkmate played on the review board gets an answer", async ({
  page,
}) => {
  await atTheEnd(
    page,
    from("3k4/Q3qP2/p1Bp2rp/5R2/1P2P3/8/P5PP/7K w - - 0 1", "1. Qb7 Rg7")
  );
  await play(page, "b7", "b8");
  await expect(coach(page)).toContainText("Checkmate");
  await expect(bar(page)).toContainText("1-0");

  // And the review goes on from there.
  await page.getByRole("button", { name: "Back to game" }).click();
  await expect(
    page.getByRole("button", { name: "Back to summary" })
  ).toBeVisible();
  await page.waitForTimeout(400);
  await play(page, "h2", "h3");
  await expect(coach(page)).toContainText(/h3 is/, { timeout: 30_000 });
  await expect(bar(page)).not.toContainText("1-0");
});

test("a stalemate played on the review board gets an answer", async ({
  page,
}) => {
  await atTheEnd(
    page,
    from("7k/8/5K2/8/8/8/8/6Q1 b - - 0 1", "1... Kh7 2. Qg3 Kh8")
  );
  await play(page, "g3", "g6");
  await expect(coach(page)).toContainText("Stalemate");
  await expect(bar(page)).toContainText("0.0");
  // No lines are still loading in the Engine tab.
  await page.getByRole("tab", { name: "Engine" }).click();
  await expect(page.getByRole("tab", { name: "Engine" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(page.locator(".MuiSkeleton-root:visible")).toHaveCount(0);
});

test("the bar shows the result at the end of a game that was mated", async ({
  page,
}) => {
  await atTheEnd(
    page,
    from("7k/8/5K2/8/8/8/8/6Q1 b - - 0 1", "1... Kh7 2. Qg7#")
  );
  await expect(bar(page)).toContainText("1-0");
});
