import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine } from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

const move = async (page: Page, from: string, to: string) => {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};

const yourTurn = (page: Page) =>
  expect(button(page, "Hint")).toBeEnabled({
    timeout: 60_000,
  });

const piece = (page: Page, square: string, code: string) =>
  page.locator(`[data-square="${square}"] [data-piece="${code}"]`);

// Opens the Play page with a game against the coach already under way.
const resumeGame = async (page: Page, you: "w" | "b", moves: string[]) => {
  await page.goto("/privacy");
  await page.evaluate(
    (saved) => localStorage.setItem("coach-game", JSON.stringify(saved)),
    {
      match: { you, elo: 1320, talk: { mood: "happy", text: "Good luck!" } },
      moves,
    }
  );
  await page.goto("/play");
  await yourTurn(page);
};

test("the coach stops you before a costly mistake counts", async ({ page }) => {
  await fastEngine(page);
  await resumeGame(page, "w", ["e4", "d6"]);

  // The queen goes where the bishop takes it: he shows the danger.
  await move(page, "d1", "g4");
  await expect(coach(page)).toContainText("I can take your queen there.", {
    timeout: 60_000,
  });
  await button(page, "Take it back").click();
  await expect(piece(page, "d1", "wQ")).toBeVisible();
  await yourTurn(page);

  // The same slip again: now he explains it.
  await move(page, "d1", "g4");
  await expect(coach(page)).toContainText(
    "I can just take your queen with my bishop.",
    { timeout: 60_000 }
  );
  await button(page, "Play on").click();
  await yourTurn(page);

  await button(page, "Resign").click();
  await button(page, "Really resign?").click();
  await expect(page.getByText("You resigned")).toBeVisible();
  await page.reload(); // a finished game waits for its review
  await button(page, "Review").click();
  await expect(page.getByText(/doesn't count in your stats/)).toBeVisible({
    timeout: 60_000,
  });
  // Reviewed: Play is ready for a new game.
  await page.goto("/play");
  await expect(button(page, "Start game")).toBeVisible();
});

test("the game ends with a summary, and your mistakes go to Practice", async ({
  page,
}) => {
  await fastEngine(page);
  await resumeGame(page, "w", ["e4", "d6"]);
  await move(page, "d1", "g4");
  await button(page, "Play on").click({ timeout: 60_000 });
  await yourTurn(page);
  await button(page, "Resign").click();
  await button(page, "Really resign?").click();

  await expect(coach(page)).toContainText("look at what I can take");
  await expect(page.getByText("0 of 1")).toBeVisible();
  await expect(
    page.getByText("One mistake is saved in Practice")
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Practice", exact: true })
    .last()
    .click();
  await expect(coach(page)).toContainText(
    "In your game against me you played 2. Qg4, a blunder."
  );
  await button(page, "Show answer").click();
  await expect(coach(page)).toContainText("The move was");
  await button(page, "Next puzzle").click();
  await page.getByRole("link", { name: "Back to the game" }).click();
  await expect(page.getByText("You resigned")).toBeVisible();

  // Practice only: it isn't one of your reviewed games.
  expect(
    await page.evaluate(() => localStorage.getItem("coach-history"))
  ).toBeNull();
});

test("he stops a named blunder too, and shows the threat", async ({ page }) => {
  await fastEngine(page);
  await resumeGame(page, "w", ["e4", "e5", "Nf3", "Nc6"]);
  await move(page, "f3", "e5"); // the Irish Gambit
  await expect(coach(page)).toContainText("I can take your knight there.", {
    timeout: 60_000,
  });
  await button(page, "Play on").click();
  await expect(coach(page)).toContainText("I can just take your knight");
  await yourTurn(page);
});

test("a hint goes from an idea, to the piece, to the move", async ({
  page,
}) => {
  await fastEngine(page);
  // His pawn on e5 is free.
  await resumeGame(page, "w", ["e4", "e5", "Nf3", "a6"]);
  await button(page, "Hint").click();
  await expect(coach(page)).toContainText("I left something you can take.");
  await expect(coach(page)).not.toContainText("f3");
  await button(page, "Hint").click();
  await expect(coach(page)).toContainText("Look at your knight on f3.");
  await button(page, "Hint").click();
  await expect(coach(page)).toContainText("I'd play Nxe5.");
  await expect(button(page, "Hint")).toBeDisabled();

  // The next turn starts fresh.
  await move(page, "f3", "e5");
  await expect(coach(page)).toContainText("pawn", { timeout: 60_000 });
  await yourTurn(page);
});

test("he doesn't repeat himself after a take-back", async ({ page }) => {
  await fastEngine(page);
  await resumeGame(page, "w", ["e4", "d5", "exd5", "Qxd5"]);
  await expect(coach(page)).toContainText("I take back.", { timeout: 60_000 });
  await move(page, "b1", "c3"); // attacks his queen
  await expect(coach(page)).toContainText(/my queen/, { timeout: 60_000 });
  await yourTurn(page);
  await button(page, "Take back").click();
  await expect(coach(page)).toContainText("take another look");
  await page.waitForTimeout(1500);
  await expect(coach(page)).not.toContainText("I take back.");
});

test("he comments, replies, and the game survives a reload", async ({
  page,
}) => {
  await page.goto("/play");
  await button(page, "Start game").click();
  await yourTurn(page);
  await expect(button(page, "Take back")).toBeDisabled();

  await move(page, "e2", "e4");
  await expect(coach(page)).toContainText(
    "You're taking space in the center.",
    {
      timeout: 60_000,
    }
  );
  await yourTurn(page);
  await page.reload();
  await yourTurn(page);
  await expect(piece(page, "e4", "wP")).toBeVisible();

  // Taking back undoes his reply and your move.
  await button(page, "Take back").click();
  await expect(piece(page, "e2", "wP")).toBeVisible();
  await yourTurn(page);
});

test("he opens the game when you play Black", async ({ page }) => {
  await page.goto("/play");
  await button(page, "Black").click();
  await button(page, "Start game").click();
  await expect(coach(page)).toContainText("You have Black, so I'll go first.");
  await yourTurn(page);
  await expect(button(page, "Take back")).toBeDisabled();
});

test("a checkmate ends the game", async ({ page }) => {
  await resumeGame(page, "w", ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"]);
  await move(page, "h5", "f7");
  await expect(page.getByText("You won by checkmate!")).toBeVisible({
    timeout: 60_000,
  });
  await button(page, "Play again").click();
  await expect(button(page, "Start game")).toBeVisible();
});

test("you can still play plain Stockfish", async ({ page }) => {
  await page.goto("/play");
  await button(page, "Play Stockfish").click();
  await button(page, "Start game").click();
  await page.getByRole("dialog").getByText("Start game").click();
  await expect(page.getByText("Game in progress")).toBeVisible();
  await move(page, "e2", "e4");
  await expect(piece(page, "e4", "wP")).toBeVisible();
  // Black's reply leaves only 15 of its pieces where they started.
  await expect(async () => {
    const home = await page
      .locator(
        '[data-square$="7"] [data-piece^="b"], [data-square$="8"] [data-piece^="b"]'
      )
      .count();
    expect(home).toBe(15);
  }).toPass({ timeout: 60_000 });

  // The choice is remembered.
  await page.reload();
  await expect(page.getByText("Play against Stockfish").first()).toBeVisible();
});

test("the home page leads to a game against the coach", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Play the coach" }).click();
  await expect(page.getByRole("button", { name: "Start game" })).toBeVisible();
});
