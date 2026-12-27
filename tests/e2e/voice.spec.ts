// The coach's voice in Play and Game Review (Practice is in its own file).
import { expect, test } from "@playwright/test";
import {
  coach,
  fastEngine,
  review,
  speech,
  spoken,
  talking,
  TRAP,
  voiceButton as button,
} from "./helpers";

test("he reads his words in a game, and stops when you move", async ({
  page,
}) => {
  await speech(page);
  await page.goto("/play");
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Start game" }).click();
  await page.waitForTimeout(600);
  expect(await spoken(page)).toEqual([]);

  await button(page).click();
  const hello = "You have White, so you go first. Good luck!";
  expect(await spoken(page)).toEqual([hello]);

  // Your move cuts him off, and what he says about it comes next.
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(1);
  const said = await spoken(page);
  expect(new Set(said).size).toBe(said.length);

  await button(page).click();
  expect(await talking(page)).toBe(false);
});

test("the choice is kept, and a reload waits for a tap", async ({ page }) => {
  await speech(page);
  await page.goto("/play");
  await button(page).click();
  await expect.poll(() => talking(page)).toBe(true);
  await page.reload();
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(600);
  expect(await spoken(page)).toEqual([]);
  await page.locator("h1").first().click({ force: true });
  await expect.poll(async () => (await spoken(page)).length).toBe(1);

  // Leaving the page stops him.
  expect(await talking(page)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect(await talking(page)).toBe(false);
});

test("he reads the moves of a review the way people say them", async ({
  page,
}) => {
  await fastEngine(page);
  await speech(page);
  await review(page, TRAP);
  await button(page).click();
  expect((await spoken(page)).length).toBeGreaterThan(0);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(coach(page)).toContainText("Nf3 is");
  await expect
    .poll(async () => (await spoken(page)).join(" "))
    .toContain("knight to f3 is");
  // The moves passed on the way there were skipped.
  expect((await spoken(page)).join(" ")).not.toContain("e5 is");
});

test("no button without a voice on the device", async ({ page }) => {
  await speech(page, false);
  await page.goto("/practice");
  await expect(coach(page).first()).toBeVisible();
  await page.waitForTimeout(600);
  await expect(button(page)).toHaveCount(0);
});
