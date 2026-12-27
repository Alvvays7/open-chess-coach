import { expect, Page } from "@playwright/test";

// A shallow engine depth keeps each review to a few seconds.
export const fastEngine = async (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem("engine-name", '"stockfish_18_lite"');
    localStorage.setItem("engine-depth-v2", "10");
    localStorage.setItem("engine-multi-pv", "3");
  });

export const coach = (page: Page) => page.locator("[aria-live=polite]");

// The coach's summary once a review is done: "You won with 92% accuracy" for
// your own game, "Here's how the game went." for someone else's.
export const SUMMARY = /accuracy|how the game went/i;

// The review's less used actions live under one More button.
export const more = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name }).click();
};

// Paste a game on the home page and wait for the coach's summary.
export const review = async (page: Page, pgn: string) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Paste a game" }).click();
  await page.getByPlaceholder(/Paste your PGN/).fill(pgn);
  await page.getByRole("button", { name: "Review my game" }).click();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
};

export const TRAP = `[White "Gus"]
[Black "Hal"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`;
