import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine, more, review, TRAP } from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const piece = (page: Page, square: string, code: string) =>
  page.locator(`[data-square="${square}"] [data-piece="${code}"]`);
const next = async (page: Page, times: number) => {
  for (let i = 0; i < times; i++) await page.keyboard.press("ArrowRight");
};
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("coach-game") ?? "null"));

// Gus's own game (White), at 5. Nxf7: his blunder.
const atTheBlunder = async (page: Page) => {
  await fastEngine(page);
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", '["Gus"]')
  );
  await review(page, TRAP);
  await next(page, 9);
  await expect(piece(page, "f7", "wN")).toBeVisible();
};

test("at your mistake you can play on from just before it, and come back", async ({
  page,
}) => {
  await atTheBlunder(page);
  await button(page, "Take back and play").click();

  await expect(page).toHaveURL(/\/play$/);
  await expect(coach(page)).toContainText("just before Nxf7");
  await expect(coach(page)).toContainText("Your move.");
  await expect(piece(page, "e5", "wN")).toBeVisible();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });

  // It survives a refresh, and the way back opens the same move.
  await page.reload();
  await expect(coach(page)).toContainText("just before Nxf7");
  await button(page, "Back to Game Review").click();
  await expect(page).toHaveURL(/\/\?game=/);
  await expect(piece(page, "f7", "wN")).toBeVisible();
  await expect(button(page, "Take back and play")).toBeVisible({
    timeout: 60_000,
  });
});

test("the coach goes first when it's his move, and a new start asks before replacing the game", async ({
  page,
}) => {
  await atTheBlunder(page);
  await more(page, "Play from here");
  await expect(coach(page)).toContainText("I'll go first.");
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  const first = await saved(page);
  expect(first.moves).toHaveLength(1);
  expect(first.match.from.fen).toMatch(/ b KQkq - 0 5$/);

  await button(page, "Back to Game Review").click();
  await expect(piece(page, "f7", "wN")).toBeVisible();
  await button(page, "Take back and play").click();
  await button(page, "Keep my game").click();
  await expect(page).toHaveURL(/\/\?game=/);
  expect(await saved(page)).toEqual(first);

  await button(page, "Take back and play").click();
  await button(page, "Start here").click();
  await expect(coach(page)).toContainText("just before Nxf7");
  expect((await saved(page)).moves).toHaveLength(0);
});

test("a game from a review stays out of your record, and Play again starts from the same position", async ({
  page,
}) => {
  await atTheBlunder(page);
  const before = await page.evaluate(() => [
    localStorage.getItem("coach-history"),
    localStorage.getItem("coach-played"),
  ]);
  await button(page, "Take back and play").click();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await button(page, "Resign").click();
  await button(page, "Really resign?").click();
  await expect(page.getByText("You resigned")).toBeVisible();
  expect(
    await page.evaluate(() => [
      localStorage.getItem("coach-history"),
      localStorage.getItem("coach-played"),
    ])
  ).toEqual(before);

  await button(page, "Play again").click();
  await expect(coach(page)).toContainText("just before Nxf7");
  await expect(piece(page, "e5", "wN")).toBeVisible();
});

test("it isn't offered once the game is over on the board", async ({
  page,
}) => {
  await atTheBlunder(page);
  await next(page, 5);
  await button(page, "More").click();
  await expect(
    page.getByRole("menuitem", { name: "Play from here" })
  ).toBeDisabled();
});

test("the same blunder again is one puzzle in Practice, not two", async ({
  page,
}) => {
  await atTheBlunder(page);
  await button(page, "Take back and play").click();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await page.locator('[data-square="e5"]').click();
  await page.locator('[data-square="f7"]').click();
  await button(page, "Play on").click({ timeout: 60_000 });
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await button(page, "Resign").click();
  await button(page, "Really resign?").click();
  await expect(page.getByText("You resigned")).toBeVisible();

  const { match } = await saved(page);
  expect(match.mistakes).toHaveLength(1);
  const [own, live] = await page.evaluate(() =>
    ["coach-history", "coach-puzzles"].map((k) =>
      JSON.parse(localStorage.getItem(k) ?? "[]")
    )
  );
  expect(
    own[0].errors.map((e: { fenBefore: string }) => e.fenBefore)
  ).toContain(match.mistakes[0].fenBefore);
  expect(live).toEqual([]);
});
