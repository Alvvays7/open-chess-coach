import { expect, test } from "@playwright/test";
import { fastEngine, review, TRAP } from "./helpers";

test("practice: showing the answer doesn't count toward the daily goal", async ({
  page,
}) => {
  await fastEngine(page);
  await page.addInitScript(() =>
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]))
  );
  // Gus's mistakes in this game become practice puzzles.
  await review(page, TRAP);
  await page.goto("/practice");
  await expect(page.getByText(/today 0\/\d+/)).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText(/The move was/)).toBeVisible();
  await expect(page.getByText(/today 0\/\d+/)).toBeVisible();
});
