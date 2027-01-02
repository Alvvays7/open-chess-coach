import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine, more, review, SUMMARY, TRAP } from "./helpers";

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

// What a review looked like before the rules for labels changed: every move in
// the stored copy gets a label that's wrong today.
const spoilLabels = (page: Page, name: string, store: string) =>
  page.evaluate(
    ([name, store]) =>
      new Promise<number>((done, fail) => {
        const open = indexedDB.open(name);
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(store, "readwrite");
          const all = tx.objectStore(store).getAll();
          let spoiled = 0;
          all.onsuccess = () => {
            for (const entry of all.result) {
              for (const p of (entry.gameEval ?? entry.eval).positions.slice(1))
                p.moveClassification = "splendid";
              tx.objectStore(store).put(entry);
              spoiled++;
            }
          };
          tx.oncomplete = () => (open.result.close(), done(spoiled));
        };
      }),
    [name, store]
  );

for (const [name, store] of [
  ["eval-cache", "evals"],
  ["games", "games"],
])
  test(`a review from ${name} opens with today's labels`, async ({ page }) => {
    await fastEngine(page);
    await review(page, TRAP);
    if (name === "games") {
      await more(page, "Save game");
      await expect(page).toHaveURL(/gameId=/);
    }
    const toTheMove = async () => {
      for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
      await expect(coach(page)).toContainText("Nxf7 is");
    };
    await toTheMove();
    const said = await coach(page).innerText();
    expect(said).toContain("Nxf7 is a blunder");

    expect(await spoilLabels(page, name, store)).toBe(1);
    await page.reload();
    if (name === "games") {
      // A saved game opens at its start.
      await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
      await toTheMove();
    }
    await expect(coach(page)).toContainText("Nxf7 is", { timeout: 60_000 });
    await expect.poll(() => coach(page).innerText()).toBe(said);
  });
