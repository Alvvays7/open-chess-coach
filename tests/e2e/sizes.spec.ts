import { expect, Page, test } from "@playwright/test";
import { fastEngine, review, TRAP } from "./helpers";

// Between "phone" and "desktop": small phones, tablets and split windows.
const WIDTHS = [320, 360, 389, 390, 430, 600, 900, 1039, 1040, 1200];

const tooWide = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("the top bar fits at every width, and every page can be reached", async ({
  page,
}) => {
  // The widest the bar gets: a long streak, and more puzzles than the goal.
  await page.addInitScript(() => {
    const days: Record<string, number> = {};
    for (let i = 0; i < 120; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const two = (n: number) => String(n).padStart(2, "0");
      days[`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`] =
        12;
    }
    localStorage.setItem("practice-habit", JSON.stringify({ goal: 10, days }));
  });
  await page.goto("/coach");
  await expect(
    page.getByRole("link", { name: /^Practice streak: 120/ })
  ).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => tooWide(page), `at ${width}`)
      .toBeLessThanOrEqual(0);
    const links = page.locator("header nav");
    const menu = page.getByRole("button", { name: "menu", exact: true });
    await expect(width >= 1040 ? links : menu).toBeVisible();
    await expect(width >= 1040 ? menu : links).toBeHidden();
  }
});

test("review: the evaluation bar stays as tall as the board when the window changes", async ({
  page,
}) => {
  await fastEngine(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await review(page, TRAP);
  const heights = () =>
    page.evaluate(() => {
      const top = document.querySelector('[data-square="a8"]')!;
      const bottom = document.querySelector('[data-square="a1"]')!;
      const board =
        bottom.getBoundingClientRect().bottom - top.getBoundingClientRect().top;
      const bar = document.querySelector('[data-testid="evaluation-bar"]')!;
      return Math.abs(bar.getBoundingClientRect().height - board);
    });
  for (const [width, height] of [
    [390, 800],
    [844, 390],
    [768, 1024],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect.poll(heights, `at ${width}x${height}`).toBeLessThan(3);
  }
});

// Words wider than the room they're given.
const cutOff = (page: Page, selector: string) =>
  page.evaluate(
    (selector) =>
      Array.from(document.querySelectorAll<HTMLElement>(selector))
        .filter((el) => {
          const words = document.createRange();
          words.selectNodeContents(el);
          return (
            el.offsetParent &&
            words.getBoundingClientRect().width > el.clientWidth
          );
        })
        .map((el) => el.textContent),
    selector
  );

test("usernames and the coach's tabs are never cut off", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Chess.com username")).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => cutOff(page, "label"), `at ${width}`).toEqual([]);
  }

  await page.evaluate(
    (record) => localStorage.setItem("coach-history", JSON.stringify([record])),
    {
      id: "g1",
      savedAt: Date.now(),
      white: "Gus",
      black: "Hal",
      student: "b",
      result: "loss",
      accuracy: 70,
      opponentAccuracy: 80,
      movesCount: 2,
      blunders: 0,
      mistakes: 0,
      inaccuracies: 0,
      missedChances: 0,
      phaseLoss: { opening: 0, middlegame: 0, endgame: 0 },
      moments: [],
      errors: [],
      pgn: "1. e4 e5 1-0",
      confirmed: true,
    }
  );
  await page.goto("/coach");
  await expect(page.getByRole("tab", { name: "Mistakes" })).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => cutOff(page, "[role=tab]"), `at ${width}`)
      .toEqual([]);
  }
});

test("on a phone, the buttons stay put when the game ends", async ({
  page,
}) => {
  await fastEngine(page);
  await page.setViewportSize({ width: 393, height: 659 });
  await page.goto("/privacy");
  await page.evaluate(() =>
    localStorage.setItem(
      "coach-game",
      JSON.stringify({
        match: {
          you: "w",
          elo: 1320,
          talk: { mood: "happy", text: "Good luck!" },
        },
        moves: ["e4", "d6"],
      })
    )
  );
  await page.goto("/play");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button("Hint")).toBeEnabled({ timeout: 60_000 });
  await button("Resign").click();
  await button("Really resign?").click();
  await expect(page.getByText("You resigned")).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await expect(button("Play again")).toBeInViewport({ ratio: 1 });
});
