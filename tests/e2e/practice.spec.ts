import { expect, Page, test } from "@playwright/test";
import {
  coach,
  fastEngine,
  review,
  speech,
  spoken,
  TRAP,
  voiceButton,
} from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const square = (page: Page, name: string) =>
  page.locator(`[data-square="${name}"]`);
const move = async (page: Page, from: string, to: string) => {
  await square(page, from).click();
  await square(page, to).click();
};
// Puzzles counted toward the daily goal.
const today = (page: Page) =>
  page.evaluate(() => {
    const { days = {} } = JSON.parse(
      localStorage.getItem("practice-habit") ?? "{}"
    );
    return Object.values<number>(days).reduce((sum, n) => sum + n, 0);
  });

// Two of Gus's mistakes against Hal: 4. Nxe5 (Nxd4 is better), then 5. Nxf7
// (Bxf7+ is better).
const PUZZLES = [
  {
    ply: 7,
    label: "4. Nxe5",
    san: "Nxe5",
    fenBefore:
      "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    goodMoves: ["f3d4"],
    winLoss: 40,
  },
  {
    ply: 9,
    label: "5. Nxf7",
    san: "Nxf7",
    fenBefore:
      "r1b1kbnr/pppp1ppp/8/4N1q1/2BnP3/8/PPPP1PPP/RNBQK2R w KQkq - 1 5",
    goodMoves: ["c4f7"],
    winLoss: 30,
  },
];
const practice = async (page: Page) => {
  await fastEngine(page);
  await page.addInitScript(
    ([pgn, puzzles]) => {
      localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]));
      if (localStorage.getItem("coach-history")) return;
      const errors = (puzzles as object[]).map((p) => ({
        ...p,
        color: "w",
        classification: "blunder",
        phase: "opening",
        tags: [],
      }));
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
            errors,
            moments: [],
            confirmed: true,
          },
        ])
      );
    },
    [TRAP, PUZZLES] as const
  );
  await page.goto("/practice");
  await expect(coach(page)).toContainText("you took the pawn on e5");
};

test("practice: a reviewed game's mistakes become puzzles", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  await review(page, TRAP);
  await page.goto("/practice");
  await expect(page.getByText(/^1 of \d/)).toBeVisible();
  await expect(button(page, "Hint")).toBeEnabled();
});

test("practice: hints, a wrong try, the move, and the end of the run", async ({
  page,
}) => {
  await practice(page);
  await expect(page.getByText("1 of 2")).toBeVisible();
  const board = page.locator("[data-boardid]");
  const place = await board.boundingBox();
  const stays = async () => expect(await board.boundingBox()).toEqual(place);

  // An idea first, then the piece, then the answer is the main button.
  await button(page, "Hint").click();
  await expect(coach(page)).not.toContainText(/[a-h][1-8]/);
  await stays();
  await button(page, "Another hint").click();
  await expect(coach(page)).toContainText("Look at your knight on f3.");
  await expect(button(page, "Show me")).toHaveCount(1);
  await stays();

  // The move from the game goes back, and doesn't count.
  await move(page, "f3", "e5");
  await expect(coach(page)).toContainText("game");
  await page.waitForTimeout(1000); // the board shakes, then the knight goes back
  await expect(square(page, "f3").locator("[data-piece=wN]")).toBeVisible();
  await stays();
  expect(await today(page)).toBe(0);

  await move(page, "f3", "d4");
  await expect(coach(page)).toContainText("Nxd4");
  await expect(coach(page)).toContainText("It trades knights.");
  expect(await today(page)).toBe(1);
  await expect(page.getByRole("link", { name: "See game" })).toHaveAttribute(
    "href",
    /review=trap&ply=7/
  );
  await stays();

  await button(page, "Next puzzle").click();
  await expect(page.getByText("2 of 2")).toBeVisible();
  await move(page, "c4", "f7");
  await expect(coach(page)).toContainText("Bxf7+");
  await button(page, "Finish").click();
  await expect(coach(page)).toContainText("You got 1 of 2 on the first try.");
  await expect(coach(page)).toContainText("comes back in about");
  await expect(
    page.getByRole("link", { name: "Back to roadmap" })
  ).toBeVisible();
});

test("practice: showing the answer doesn't count toward the daily goal", async ({
  page,
}) => {
  await practice(page);
  await button(page, "Show me").click();
  await expect(coach(page)).toContainText("Nxd4");
  await expect(button(page, "Next puzzle")).toBeVisible();
  expect(await today(page)).toBe(0);
});

test("practice: the puzzle and its buttons fit on one screen", async ({
  page,
}) => {
  await practice(page);
  await expect(button(page, "Hint")).toBeInViewport({ ratio: 1 });
  await expect(square(page, "a1")).toBeInViewport({ ratio: 1 });
  await expect(square(page, "h8")).toBeInViewport({ ratio: 1 });
});

test("practice: the daily goal is one button away", async ({ page }) => {
  await practice(page);
  await button(page, "Goal").click();
  await page.getByRole("menuitemradio", { name: "10 puzzles a day" }).click();
  await button(page, "Goal").click();
  await expect(
    page.getByRole("menuitemradio", { name: "10 puzzles a day" })
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("0 done today")).toBeVisible();
});

test("practice: he reads the puzzle, the hint and the answer out loud", async ({
  page,
}) => {
  await speech(page);
  await practice(page);
  await voiceButton(page).click();
  const said = async () => (await spoken(page)).join(" ");
  expect(await said()).toContain("you took the pawn on e5");
  await button(page, "Hint").click();
  await button(page, "Another hint").click();
  await expect.poll(said).toContain("Look at your knight on f3.");
  await move(page, "f3", "d4");
  await expect.poll(said).toContain("knight takes d4");
  const lines = await spoken(page);
  expect(new Set(lines).size).toBe(lines.length);
});
