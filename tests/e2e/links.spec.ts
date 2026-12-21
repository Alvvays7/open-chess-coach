import { expect, test } from "@playwright/test";

// Links that lead nowhere explain themselves instead of showing an empty page.
for (const [query, text] of [
  ["?review=nothere", "isn't in your coach stats any more"],
  ["?gameId=999", "saved game isn't here any more"],
  ["?game=nothere", "opened in another browser"],
  ["?pgn=zBROKEN", "cut off or damaged"],
]) {
  test(`dead link ${query}`, async ({ page }) => {
    await page.goto(`/${query}`);
    await expect(page.getByText(text)).toBeVisible();
  });
}

test("unknown pages get the coach's not-found page", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "That page isn't here." })).toBeVisible();
  await page.getByRole("link", { name: "Review a game" }).click();
  await expect(page.getByPlaceholder(/Paste your PGN/)).toBeVisible();
});

test("every page in the menu opens", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Saved", "Coach", "Practice", "Play", "Openings", "Roadmap", "Review"]) {
    await page.getByRole("navigation").getByRole("link", { name }).click();
    await expect(page.locator("main")).not.toBeEmpty();
  }
});
