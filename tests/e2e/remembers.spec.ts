import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine, review, TRAP } from "./helpers";

// Someone who has been here before.
const seed = (page: Page, saved: Record<string, unknown>) =>
  page.addInitScript((saved) => {
    for (const [key, value] of Object.entries(saved))
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(value));
  }, saved);

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const main = (page: Page, name: string) =>
  page.getByRole("main").getByRole("button", { name, exact: true });

// A fake Chess.com where Gus just lost to Hal. It answers when told to.
const chessCom = async (page: Page, ready: Promise<unknown>) => {
  const api = "https://api.chess.com/pub/player/gus/games";
  await page.route("https://api.chess.com/**", async (r) => {
    await ready;
    if (r.request().url().endsWith("archives"))
      return r.fulfill({ json: { archives: [`${api}/2026/12`] } });
    return r.fulfill({
      json: {
        games: [
          {
            uuid: "g1",
            url: "https://www.chess.com/game/live/1",
            pgn: TRAP,
            end_time: Math.floor(Date.now() / 1000),
            rules: "chess",
            time_control: "600",
            white: { username: "Gus", rating: 900 },
            black: { username: "Hal", rating: 950 },
          },
        ],
      },
    });
  });
};

test("he names the next thing at once, and your new game arrives without a jump", async ({
  page,
}) => {
  await fastEngine(page);
  await seed(page, { "my-accounts": { chesscom: "gus" } });
  let answer = () => {};
  await chessCom(page, new Promise<void>((r) => (answer = r)));
  await page.goto("/");
  await expect(title(page)).toHaveText("Ready for a game");
  await expect(page.getByText("Good to see you. Fancy a game?")).toBeVisible();
  const before = await page
    .getByRole("link", { name: "Play a game", exact: true })
    .boundingBox();

  answer();
  await expect(page.getByText("You lost to Hal today.")).toBeVisible();
  await expect(title(page)).toHaveText("A game to review");
  const after = await main(page, "Review the game").boundingBox();
  expect(after?.y).toBe(before?.y);

  // The next visit is offline: he still knows.
  await page.unroute("https://api.chess.com/**");
  await page.route("https://api.chess.com/**", (r) => r.abort());
  await page.reload();
  await expect(page.getByText("You lost to Hal today.")).toBeVisible();
  await main(page, "Review the game").click();
  await expect(page.getByText("Hal").first()).toBeVisible();
  await expect(main(page, "Review the game")).toHaveCount(0);
});

test("he offers to go on with the game you didn't finish", async ({ page }) => {
  await fastEngine(page);
  await seed(page, {
    "coach-game": {
      match: {
        you: "w",
        elo: 1320,
        talk: { mood: "happy", text: "Your move." },
      },
      moves: ["e4", "e5"],
    },
  });
  await page.goto("/");
  await expect(title(page)).toHaveText("Your unfinished game");
  await expect(
    page.getByText("Our game isn't finished yet. It's your move.")
  ).toBeVisible();
  await page.getByRole("link", { name: "Continue the game" }).click();
  await expect(page).toHaveURL(/\/play$/);
  await expect(
    page.locator('[data-square="e5"] [data-piece="bP"]')
  ).toBeVisible();
});

test("a new visitor isn't welcomed back", async ({ page }) => {
  await page.goto("/");
  await expect(title(page)).toHaveText("Understand every move you play");
});

// Three games Gus lost to Hal, a day apart.
const lost = [4, 3, 2].map((days, i) => {
  const day = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, ".");
  return {
    id: `lost-${days}`,
    savedAt: Date.now() - days * 24 * 60 * 60 * 1000,
    white: "Gus",
    black: "Hal",
    student: "w",
    result: "loss",
    accuracy: 60,
    opponentAccuracy: 80,
    movesCount: 40,
    blunders: 0,
    mistakes: 0,
    inaccuracies: 0,
    missedChances: 0,
    phaseLoss: { opening: 0, middlegame: 0, endgame: 0 },
    moments: [],
    errors: [],
    pgn: `[White "Gus"]\n[Black "Hal"]\n[UTCDate "${day}"]\n[UTCTime "12:00:00"]\n[Result "0-1"]\n\n1. e4 ${["e5", "c5", "d6"][i]} 0-1`,
    confirmed: true,
  };
});

test("a review remembers your last games", async ({ page }) => {
  await fastEngine(page);
  await seed(page, { "coach-my-names": ["gus"], "coach-history": lost });
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, ".");
  await review(
    page,
    `[White "Gus"]\n[Black "Hal"]\n[UTCDate "${today}"]\n[UTCTime "00:00:01"]\n[Result "1-0"]\n\n` +
      "1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0"
  );
  await expect(coach(page)).toContainText(
    /The last time I saw you play this opponent, you lost|I saw you lose three in a row/
  );
});

test("he remembers your last game against him", async ({ page }) => {
  await fastEngine(page);
  await seed(page, {
    "coach-played": [
      {
        at: Date.now() - 60 * 60 * 1000,
        result: "win",
        mistakes: 0,
        habits: [],
        said: [],
      },
    ],
  });
  await page.goto("/play");
  await page
    .getByRole("button", { name: /^(Play|Start)/ })
    .last()
    .click();
  await expect(coach(page)).toContainText("You won last time");
});
