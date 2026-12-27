// Things that go wrong around the app: no engine, a full browser, a second
// tab, a broken link. The page says so, and no move or puzzle gets lost.
import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine, SUMMARY, TRAP } from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const move = async (page: Page, from: string, to: string) => {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};
const NOT_WORKING = "The chess engine isn't working.";
const ENGINE = /stockfish[^/]*\.(js|wasm)$/;

const fillStorage = (page: Page) =>
  page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });

const savedMoves = (page: Page): Promise<string[]> =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("coach-game") ?? "{}").moves ?? []
  );

// A game against the coach, saved after 1. e4 e5.
const coachGame = async (page: Page) => {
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
};

test("review: without the engine he says so, and Analyze loads it", async ({
  page,
}) => {
  await fastEngine(page);
  await page.route(ENGINE, (route) => route.abort());
  await page.goto("/");
  await button(page, "Paste a game").click();
  await page.getByPlaceholder(/Paste your PGN/).fill(TRAP);
  await button(page, "Review my game").click();
  await expect(coach(page)).toContainText(NOT_WORKING);

  await page.unroute(ENGINE);
  await button(page, "Analyze").click();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
});

test("play: without the engine he says so, and Try again loads it", async ({
  page,
}) => {
  await fastEngine(page);
  await page.route(ENGINE, (route) => route.abort());
  await coachGame(page);
  await expect(page.getByText(NOT_WORKING)).toBeVisible();

  await page.unroute(ENGINE);
  await button(page, "Try again").click();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByText(NOT_WORKING)).toBeHidden();
});

test("play: an engine that keeps crashing says so, and can be restarted", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript(() => {
    const w = window as unknown as { broken: boolean };
    w.broken = true;
    const Real = window.Worker;
    window.Worker = class extends Real {
      postMessage(message: unknown) {
        if (w.broken && String(message).startsWith("go"))
          setTimeout(() => this.dispatchEvent(new ErrorEvent("error")), 50);
        else super.postMessage(message);
      }
    } as typeof Worker;
  });
  await coachGame(page);
  await expect(page.getByText(NOT_WORKING)).toBeVisible({ timeout: 60_000 });

  await page.evaluate(() => {
    (window as unknown as { broken: boolean }).broken = false;
  });
  await button(page, "Try again").click();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await move(page, "g1", "f3");
  await expect
    .poll(() => savedMoves(page), { timeout: 60_000 })
    .toHaveLength(4);
});

test("review: a full browser says your game isn't counted", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  await page.goto("/");
  await button(page, "Paste a game").click();
  await fillStorage(page);
  await page.getByPlaceholder(/Paste your PGN/).fill(TRAP);
  await button(page, "Review my game").click();
  await expect(coach(page)).toContainText(SUMMARY, { timeout: 60_000 });
  await expect(
    page.getByText("This browser wouldn't save this game to your coach stats.")
  ).toBeVisible();
});

test("play: a second tab follows the game and never loses moves", async ({
  page,
  context,
}) => {
  await fastEngine(page);
  await coachGame(page);
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });

  // The new tab has the game now, and the old one says so.
  const other = await context.newPage();
  await other.goto("/play");
  await expect(button(page, "Play here")).toBeVisible();
  await expect(coach(page)).toContainText("in another tab");
  await expect(button(other, "Hint")).toBeEnabled({ timeout: 60_000 });
  await move(other, "g1", "f3");
  await expect
    .poll(() => savedMoves(other), { timeout: 60_000 })
    .toHaveLength(4);
  const moves = await savedMoves(other);
  // The first tab shows that move, and can't play its own.
  await expect(
    page.locator('[data-square="f3"] [data-piece="wN"]')
  ).toBeVisible();
  await move(page, "d2", "d4");
  expect(await savedMoves(page)).toEqual(moves);

  // Taking the game back goes on from there.
  await button(page, "Play here").click();
  await expect(button(other, "Play here")).toBeVisible();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await move(page, "b1", "c3");
  await expect
    .poll(() => savedMoves(page), { timeout: 60_000 })
    .toHaveLength(6);
  expect((await savedMoves(page)).slice(0, 4)).toEqual(moves);
});

test("play: a hint that comes after your move is dropped", async ({ page }) => {
  await fastEngine(page);
  // The engine's answers can be held back.
  await page.addInitScript(() => {
    const w = window as unknown as { hold: boolean; held: (() => void)[] };
    w.hold = false;
    w.held = [];
    const Real = window.Worker;
    window.Worker = class extends Real {
      postMessage(message: unknown) {
        if (w.hold && String(message).startsWith("go"))
          w.held.push(() => super.postMessage(message));
        else super.postMessage(message);
      }
    } as typeof Worker;
    // Every hint he gives is saved with the game.
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "coach-game" && JSON.parse(value).match?.talk?.hint)
        document.documentElement.dataset.hinted = "yes";
      save.call(this, key, value);
    };
  });
  await page.goto("/play");
  await page.evaluate(() => {
    (window as unknown as { hold: boolean }).hold = true;
  });
  await button(page, "Start game").click();
  await expect(button(page, "Hint")).toBeEnabled({ timeout: 60_000 });
  await button(page, "Hint").click();
  await move(page, "a2", "a3");
  const said = page.locator("[aria-live=polite]").first();
  await page.evaluate(() => {
    const w = window as unknown as { hold: boolean; held: (() => void)[] };
    w.hold = false;
    w.held.forEach((go) => go());
  });
  await expect
    .poll(() => savedMoves(page), { timeout: 60_000 })
    .toHaveLength(2);
  await expect(said).not.toHaveText("");
  await expect(page.locator("html")).not.toHaveAttribute("data-hinted");

  // He still gives one when you wait for it.
  await button(page, "Hint").click();
  await expect(page.locator("html")).toHaveAttribute("data-hinted", "yes", {
    timeout: 60_000,
  });
});

test("practice: leaving a focus starts all puzzles from the first", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript((pgn) => {
    if (localStorage.getItem("coach-history")) return;
    const error = (ply: number, phase: string, winLoss: number) => ({
      ply,
      label: "4. Nxe5",
      san: "Nxe5",
      fenBefore:
        "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
      goodMoves: ["f3d4"],
      winLoss,
      color: "w",
      classification: "blunder",
      phase,
      tags: [],
    });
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
          errors: [error(7, "opening", 40), error(9, "middlegame", 30)],
          moments: [],
          confirmed: true,
        },
      ])
    );
  }, TRAP);
  await page.goto("/practice?focus=opening");
  await move(page, "f3", "d4");
  await button(page, "Finish").click();
  await expect(page.getByText(/all of them/i)).toBeVisible();
  // By the menu, so the page itself stays.
  await page.evaluate(() =>
    document.querySelector<HTMLAnchorElement>('a[href="/practice"]')?.click()
  );
  await expect(page).not.toHaveURL(/focus/);
  await expect(coach(page)).toContainText(/took the pawn on e5/i);
});

test("review: a broken saved-game link says the game isn't here", async ({
  page,
}) => {
  await page.goto("/?gameId=abc");
  await expect(page).toHaveURL(/missing=saved/);
  await expect(button(page, "Paste a game")).toBeVisible();
});
