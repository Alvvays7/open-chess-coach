import { expect, Page, test } from "@playwright/test";
import { coach, fastEngine } from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

const move = async (page: Page, from: string, to: string) => {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
};

const yourTurn = (page: Page) =>
  expect(page.getByText("Your move", { exact: true })).toBeVisible({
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
      match: { you, elo: 1320, talk: { mood: "happy", title: "Good luck!" } },
      moves,
    }
  );
  await page.goto("/play");
  await yourTurn(page);
};

test("the coach stops you before a costly mistake counts", async ({ page }) => {
  await fastEngine(page);
  await resumeGame(page, "w", ["e4", "d6"]);

  // The queen goes where the bishop takes it: he asks, but doesn't tell.
  await move(page, "d1", "g4");
  await expect(coach(page)).toContainText("What can Black take now?", {
    timeout: 60_000,
  });
  await button(page, "Take it back").click();
  await expect(piece(page, "d1", "wQ")).toBeVisible();
  await yourTurn(page);

  // The same slip again: now he explains it.
  await move(page, "d1", "g4");
  await expect(coach(page)).toContainText(
    "The queen on g4 can just be taken with Bxg4",
    { timeout: 60_000 }
  );
  await button(page, "Play on").click();
  await yourTurn(page);

  await button(page, "Resign").click();
  await button(page, "Really resign?").click();
  await expect(page.getByText("You resigned")).toBeVisible();
  await page.reload(); // a finished game waits for its review
  await button(page, "Review this game").click();
  await expect(page.getByText(/doesn't count in your stats/)).toBeVisible({
    timeout: 60_000,
  });
  // Reviewed: Play is ready for a new game.
  await page.goto("/play");
  await expect(button(page, "Start game")).toBeVisible();
});

test("he comments, replies, and the game survives a reload", async ({
  page,
}) => {
  await page.goto("/play");
  await button(page, "Start game").click();
  await yourTurn(page);
  await expect(button(page, "Take back")).toBeDisabled();

  await move(page, "e2", "e4");
  await expect(coach(page)).toContainText("King's Pawn Game", {
    timeout: 60_000,
  });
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
  await expect(coach(page)).toContainText("You have Black, so I start.");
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
