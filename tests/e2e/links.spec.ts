import { expect, Page, test } from "@playwright/test";
import { fastEngine, TRAP } from "./helpers";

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
  await expect(
    page.getByRole("heading", { name: "That page isn't here." })
  ).toBeVisible();
  await page.getByRole("link", { name: "Review a game" }).click();
  await expect(
    page.getByRole("heading", { name: "Understand every move you play" })
  ).toBeVisible();
});

test("every page in the menu opens", async ({ page, isMobile }) => {
  await page.goto("/");
  for (const name of [
    "Saved",
    "Coach",
    "Practice",
    "Play",
    "Openings",
    "Roadmap",
    "Review",
  ]) {
    // On a phone the pages sit in the menu drawer.
    if (isMobile) await page.getByRole("button", { name: "menu" }).click();
    await page
      .getByRole("navigation")
      .getByRole("link", { name, exact: true })
      .click();
    await expect(page.locator("main")).not.toBeEmpty();
  }
});

test("the privacy page opens from the footer and can delete everything", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("roadmap-rating", "1500"));
  await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy", level: 1 })
  ).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await expect(page.getByText("Done. Everything the app kept")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("roadmap-rating"))
  ).toBeNull();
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
  // Wait until the app has handled the broken link: the page redraws then,
  // and a click during it can miss the footer.
  await expect(page).toHaveURL(/missing=broken/);
  const [issue] = await Promise.all([
    context.waitForEvent("page"),
    page
      .locator("footer")
      .getByRole("link", { name: "Report a problem" })
      .click(),
  ]);
  const url = issue.url();
  await issue.close();
  expect(url).toContain("github.com/Alvvays7/open-chess-coach/issues/new");
  expect(url).not.toContain("zBROKEN");
});

test("a backup brings everything back after the data is deleted", async ({
  page,
}) => {
  await page.goto("/coach");
  await page.evaluate(() => {
    localStorage.setItem("roadmap-rating", "1640");
    localStorage.setItem("coach-my-names", JSON.stringify(["Gus"]));
  });
  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download my backup" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^open-chess-coach-backup-.*\.json$/
  );
  const file = await download.path();

  await page.goto("/privacy");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await expect(page.getByText("Done. Everything the app kept")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("roadmap-rating"))
  ).toBeNull();

  await page.getByTestId("backup-file").setInputFiles(file);
  await expect(page.getByRole("dialog")).toContainText("Restore this backup?");
  await page.getByRole("button", { name: "Restore" }).click();
  // A restore reloads the page; a read that lands mid-reload just tries again.
  await expect
    .poll(() =>
      page
        .evaluate(() => localStorage.getItem("roadmap-rating"))
        .catch(() => null)
    )
    .toBe("1640");
});

test("deleting right after a backup, on the same page, doesn't hang", async ({
  page,
}) => {
  await page.goto("/privacy");
  await page.evaluate(() => localStorage.setItem("roadmap-rating", "1640"));
  await page.reload();
  await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download my backup" }).click(),
  ]);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await expect(page.getByText("Done. Everything the app kept")).toBeVisible();
});

test("a Lichess rating is placed on the Roadmap's Chess.com scale", async ({
  page,
}) => {
  await page.goto("/roadmap");
  await page.getByLabel("Your rating").fill("1500");
  await expect(page.getByText("You're in stage 4")).toBeVisible();
  await page.getByLabel("Rated on", { exact: true }).click();
  await page.getByRole("option", { name: "Lichess rapid" }).click();
  await expect(page.getByText("You're in stage 2")).toBeVisible();
  await expect(page.getByText(/≈ 1\d{3} on Chess.com rapid/)).toBeVisible();
});

test("clearing your typed rating really forgets it", async ({ page }) => {
  await page.goto("/roadmap");
  const box = page.getByLabel("Your rating");
  await box.fill("800");
  await expect(page.getByText("You're in stage 2")).toBeVisible();
  await box.fill("");
  await page.reload();
  await expect(page.getByText("Let's find where you are.")).toBeVisible();
  await expect(page.getByLabel("Your rating")).toHaveValue("");
});

test("the Roadmap opens on your stage, with your saved ticks and goal", async ({
  page,
}) => {
  await page.goto("/roadmap");
  await page.evaluate(() => {
    localStorage.setItem("roadmap-rating", "900");
    localStorage.setItem("coach-goal", "1500");
    localStorage.setItem("roadmap-done", JSON.stringify(["f-values"]));
  });
  await page.reload();
  const stage = page.getByRole("region", { name: "2. See the tactics" });
  await expect(stage).toContainText("You are here");
  await expect(page.getByText("Goal 1500")).toBeVisible();

  // The rating is a quiet button until you want to change it.
  await expect(page.getByLabel("Your rating")).toHaveCount(0);
  await page.getByRole("button", { name: /Rated 900/ }).click();
  await expect(page.getByLabel("Your rating")).toHaveValue("900");

  // A tick made in your stage is kept, next to the ones from before.
  await expect(stage).toContainText("0 of 6 ticked");
  await stage.getByRole("checkbox").first().click();
  await expect(stage).toContainText("1 of 6 ticked");
  await page.reload();
  await expect(stage.getByRole("checkbox").first()).toBeChecked();
  const past = page.getByRole("button", { name: /1\. Stop giving pieces/ });
  await expect(past).toContainText("Passed");
  await past.click();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
});

test("a shared game opens without being sent to the server", async ({
  page,
}) => {
  const pgn =
    '[White "Gus"]\n[Black "Hal"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
  const code = "r" + Buffer.from(pgn).toString("base64url");
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(`/#pgn=${code}&side=b`);
  await expect(page).toHaveURL(/\?game=/);
  await expect(page.getByText("Gus").first()).toBeVisible();
  expect(
    requests.filter((u) => u.includes(code) || u.includes("pgn="))
  ).toEqual([]);
});

test("Delete all my data also works with the app open in another tab", async ({
  page,
  context,
}) => {
  await page.goto("/database");
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const r = indexedDB.open("games", 1);
        r.onupgradeneeded = () =>
          r.result.createObjectStore("games", {
            keyPath: "id",
            autoIncrement: true,
          });
        r.onsuccess = () => {
          const tx = r.result.transaction("games", "readwrite");
          tx.objectStore("games").put({
            pgn: '[White "OtherTab"]\n[Black "Hal"]\n\n1. e4 *',
            white: { name: "OtherTab" },
            black: { name: "Hal" },
          });
          tx.oncomplete = () => (r.result.close(), done());
        };
      })
  );
  await page.reload();
  await expect(page.getByText("OtherTab").first()).toBeVisible();

  const privacy = await context.newPage();
  await privacy.goto("/privacy");
  privacy.once("dialog", (d) => d.accept());
  await privacy.getByRole("button", { name: "Delete all my data" }).click();
  await expect(
    privacy.getByText("Done. Everything the app kept")
  ).toBeVisible();
  // The other tab started over and no longer shows the game.
  await expect(page.getByText("OtherTab")).toHaveCount(0);
  const left = await privacy.evaluate(
    () =>
      new Promise<number>((done) => {
        const r = indexedDB.open("games", 1);
        r.onupgradeneeded = () =>
          r.result.createObjectStore("games", {
            keyPath: "id",
            autoIncrement: true,
          });
        r.onsuccess = () => {
          const q = r.result.transaction("games").objectStore("games").count();
          q.onsuccess = () => (r.result.close(), done(q.result));
        };
      })
  );
  expect(left).toBe(0);
});

test("the Roadmap follows a rating typed in another tab", async ({
  page,
  context,
}) => {
  await page.goto("/roadmap");
  await expect(page.getByText("Let's find where you are.")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/roadmap");
  await other.getByLabel("Your rating").fill("800");
  await expect(page.getByText("You're in stage 2")).toBeVisible();
});

test("the home page shows both ways in and what comes after a review", async ({
  page,
}) => {
  await fastEngine(page);
  await page.goto("/");
  // Usernames first; pasting is one click away.
  await expect(page.getByLabel("Chess.com username")).toBeVisible();
  await expect(page.getByPlaceholder(/Paste your PGN/)).toHaveCount(0);
  await page.getByRole("button", { name: "Paste a game" }).click();
  await expect(page.getByPlaceholder(/Paste your PGN/)).toBeVisible();

  for (const [name, path] of [
    ["Coach", "/coach"],
    ["Practice", "/practice"],
    ["Openings", "/openings"],
    ["Roadmap", "/roadmap"],
  ]) {
    await expect(
      page.getByRole("main").getByRole("link", { name: new RegExp(`^${name}`) })
    ).toHaveAttribute("href", new RegExp(`${path}$`));
  }
  await expect(
    page.getByRole("link", { name: "Set up the AI coach" })
  ).toHaveAttribute("href", /\/ai-settings$/);

  // A review started from lower down the page opens at the top.
  await page.evaluate(() => window.scrollTo(0, 400));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Try a famous game" }).click();
  await expect(page.getByText("Paul Morphy").first()).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

// A fake Chess.com with one game for "gus", so no test depends on the network.
const fakeChessCom = async (page: Page) => {
  const api = "https://api.chess.com/pub/player/gus/games";
  await page.route(`${api}/archives`, (r) =>
    r.fulfill({ json: { archives: [`${api}/2026/12`] } })
  );
  await page.route(`${api}/2026/12`, (r) =>
    r.fulfill({
      json: {
        games: [
          {
            uuid: "g1",
            url: "https://www.chess.com/game/live/1",
            pgn: TRAP,
            end_time: 1_797_000_000,
            rules: "chess",
            time_control: "600",
            white: { username: "Gus", rating: 900 },
            black: { username: "Hal", rating: 950 },
          },
        ],
      },
    })
  );
};

test("empty pages ask for your username right there", async ({ page }) => {
  for (const path of ["/coach", "/openings"]) {
    await page.goto(path);
    await expect(page.getByLabel("Chess.com username")).toBeVisible();
    await expect(page.locator('a[href$="#my-games"]')).toHaveCount(0);
  }
  // Nothing to back up yet: only the way to bring a backup back.
  await page.goto("/coach");
  await expect(
    page.getByRole("button", { name: "Restore from backup" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download my backup" })
  ).toHaveCount(0);

  await page.goto("/roadmap");
  await page.getByRole("button", { name: "Add my username" }).click();
  await expect(page.getByLabel("Chess.com username")).toBeVisible();
});

test("a review started on the empty Coach page keeps going as the page fills in", async ({
  page,
}) => {
  await fastEngine(page);
  await fakeChessCom(page);
  await page.goto("/coach");
  await page.getByLabel("Chess.com username").fill("gus");
  await page.getByRole("button", { name: "Find my games" }).click();
  await page.getByRole("button", { name: "Review 1 game" }).click();
  // The coach fills in, and the box stays to say it's done.
  await expect(page.getByText("Done! 1 game reviewed.")).toBeVisible({
    timeout: 60_000,
  });
  await page.getByRole("tab", { name: "Games" }).click();
  await expect(
    page.getByRole("heading", { name: "Reviewed games" })
  ).toBeVisible();
});

test("the Saved page explains itself when empty", async ({ page }) => {
  await page.goto("/database");
  await expect(page.getByText("No saved games yet")).toBeVisible();
  await expect(page.getByRole("list", { name: "Saved games" })).toBeHidden();
  await page.getByRole("link", { name: "Review a game" }).click();
  await expect(
    page.getByRole("heading", { name: "Understand every move you play" })
  ).toBeVisible();
});

test("a game Chess.com hasn't shared yet: the list says so, then shows it", async ({
  page,
}) => {
  const api = "https://api.chess.com/pub/player/gus";
  const now = Math.floor(Date.now() / 1000);
  const game = (id: string, black: string, end_time: number) => ({
    uuid: id,
    url: `https://www.chess.com/game/live/${id}`,
    pgn: TRAP,
    end_time,
    rules: "chess",
    time_control: "600",
    white: { username: "Gus", rating: 900 },
    black: { username: black, rating: 950 },
  });
  const games = [game("g1", "Hal", now - 7200)];
  let played = now - 7200;
  await page.route("https://api.chess.com/**", (r) => {
    const url = r.request().url();
    if (url.endsWith("/stats"))
      return r.fulfill({ json: { chess_rapid: { last: { date: played } } } });
    if (url.endsWith("/archives"))
      return r.fulfill({ json: { archives: [`${api}/games/2026/12`] } });
    return r.fulfill({ json: { games } });
  });
  await page.addInitScript(() =>
    localStorage.setItem("my-accounts", '{"chesscom":"gus"}')
  );
  await page.goto("/");
  await expect(page.getByText("vs Hal")).toBeVisible();
  const refresh = page.getByRole("button", { name: "Refresh" });
  await refresh.click();
  await expect(page.getByText("No newer games yet.")).toBeVisible();

  // You finish a game, and Chess.com still hands out the old list.
  played = now - 60;
  await refresh.click();
  await expect(page.getByText("Chess.com hasn't shared it yet")).toBeVisible();
  await expect(page.getByText("No newer games yet.")).toHaveCount(0);

  games.push(game("g2", "Ida", now - 60));
  await refresh.click();
  await expect(page.getByText("vs Ida")).toBeVisible();
  await expect(page.getByText("hasn't shared it yet")).toHaveCount(0);
});
