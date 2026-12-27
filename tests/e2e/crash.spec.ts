// The engine can crash (a phone short of memory) and the browser's storage can
// be full. The page must say so, or carry on, and never blame the player.
import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine, SUMMARY, TRAP } from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const move = async (page: Page, from: string, to: string) => {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};

declare global {
  interface Window {
    crashes: number; // how many more searches end in a crash
    crashed: number;
  }
}

// The real engine, whose next searches crash while window.crashes is above 0.
const fragileEngine = (page: Page, crashes: number) =>
  page.addInitScript((crashes) => {
    window.crashes = crashes;
    window.crashed = 0;
    const Real = window.Worker;
    window.Worker = class extends Real {
      private dead = false;
      postMessage(message: unknown) {
        if (this.dead) return;
        if (String(message).startsWith("go") && window.crashes > 0) {
          window.crashes--;
          window.crashed++;
          this.dead = true;
          setTimeout(() => this.dispatchEvent(new ErrorEvent("error")), 50);
          return;
        }
        super.postMessage(message);
      }
    } as typeof Worker;
  }, crashes);

const crashed = (page: Page) => page.evaluate(() => window.crashed);

// One puzzle: 4. Nxe5 was the mistake, 4. Nxd4 is better.
const practice = async (page: Page) => {
  await fastEngine(page);
  await page.addInitScript((pgn) => {
    if (localStorage.getItem("coach-history")) return;
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]));
    localStorage.setItem(
      "coach-history",
      JSON.stringify([
        {
          id: "trap",
          savedAt: Date.now(),
          white: "Gus",
          black: "Hal",
          student: "w",
          result: "loss",
          pgn,
          errors: [
            {
              ply: 7,
              label: "4. Nxe5",
              san: "Nxe5",
              fenBefore:
                "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
              goodMoves: ["f3d4"],
              winLoss: 40,
              color: "w",
              classification: "blunder",
              phase: "opening",
              tags: [],
            },
          ],
          moments: [],
          confirmed: true,
        },
      ])
    );
  }, TRAP);
  await page.goto("/practice");
  await expect(coach(page)).toContainText("you took the pawn on e5");
};

test("review: a crashed engine says so, and Analyze tries again", async ({
  page,
}) => {
  await fastEngine(page);
  await fragileEngine(page, 100);
  await page.goto("/");
  await button(page, "Paste a game").click();
  await page.getByPlaceholder(/Paste your PGN/).fill(TRAP);
  await button(page, "Review my game").click();
  await expect(coach(page)).toContainText("Press Analyze to try again.");

  await page.evaluate(() => (window.crashes = 0));
  await button(page, "Analyze").click();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
});

test("practice: a crash never marks your move wrong", async ({ page }) => {
  await fragileEngine(page, 1);
  await practice(page);
  // Not the saved answer, so he has to look at it.
  await move(page, "c4", "f7");
  await expect(coach(page)).toContainText("It doesn't count. Try it again.");
  expect(await crashed(page)).toBe(1);

  await move(page, "f3", "d4");
  await expect(coach(page)).toContainText("Nxd4");
  // Solved on the first try: it comes back later, not right away.
  const saved = await page.evaluate(() => localStorage.getItem("practice-srs"));
  expect(saved).toContain('"box":1');
});

test("practice: the right move is right, even with full storage", async ({
  page,
}) => {
  await practice(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await move(page, "f3", "d4");
  await expect(coach(page)).toContainText("It trades knights.");
  await expect(button(page, "Finish")).toBeVisible();
});

test("play: the coach carries on after a crash", async ({ page }) => {
  await fastEngine(page);
  await fragileEngine(page, 0);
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
        moves: ["e4", "e5"],
      })
    )
  );
  await page.goto("/play");
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await page.evaluate(() => (window.crashes = 1));
  await move(page, "g1", "f3");
  await expect.poll(() => crashed(page)).toBe(1);
  // Black has answered, and it's your move again.
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  const moves = await page.evaluate(
    () => JSON.parse(localStorage.getItem("coach-game") ?? "{}").moves
  );
  expect(moves).toHaveLength(4);
});
