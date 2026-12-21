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

test("the privacy page opens from the footer and can delete everything", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("roadmap-rating", "1500"));
  await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy", level: 1 })).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await expect(page.getByText("Done. Everything the app kept")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("roadmap-rating"))).toBeNull();
});

test("Report a problem opens a GitHub issue without the game", async ({
  page,
  context,
}) => {
  // Don't really open GitHub: answer the issue page with an empty one.
  await context.route("https://github.com/**", (r) =>
    r.fulfill({ status: 200, body: "" })
  );
  await page.goto("/?pgn=zBROKEN");
  const [issue] = await Promise.all([
    context.waitForEvent("page"),
    page.locator("footer").getByRole("link", { name: "Report a problem" }).click(),
  ]);
  const url = issue.url();
  await issue.close();
  expect(url).toContain("github.com/Alvvays7/open-chess-coach/issues/new");
  expect(url).not.toContain("zBROKEN");
});
