import { expect, test } from "@playwright/test";
import { coach, fastEngine, SUMMARY, TRAP } from "./helpers";

// Some browsers block a site's storage (all cookies blocked): then even
// reading it throws. The app must still work, and say nothing will be kept.
test("storage blocked: pages work, and a review runs", async ({ page }) => {
  await fastEngine(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const boom = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    for (const name of ["localStorage", "sessionStorage", "indexedDB"])
      Object.defineProperty(window, name, { get: boom, configurable: true });
  });

  for (const path of ["/coach", "/database", "/practice", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByText(/blocks this site from saving/)).toBeVisible();
  }

  await page.goto("/");
  await page.getByRole("button", { name: "Paste a game" }).click();
  await page.getByPlaceholder(/Paste your PGN/).fill(TRAP);
  await page.getByRole("button", { name: "Review my game" }).click();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
  await page.getByRole("button", { name: "I'm Hal" }).click();
  await expect(coach(page)).toContainText(/You won/);
  expect(errors).toEqual([]);
});
