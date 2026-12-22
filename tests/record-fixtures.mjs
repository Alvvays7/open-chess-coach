// Reviews every game in fixtures/games.mjs with the real app and engine, and
// saves the engine's results as fixtures/<name>.json for the unit tests.
// Needs the dev server running (npm run dev). Run: npm run test:record
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { GAMES } from "./fixtures/games.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "fixtures");

const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "chrome",
});
const page = await browser.newPage();
await page.goto(BASE);
await page.evaluate(() => {
  localStorage.setItem("engine-name", '"stockfish_18_lite"');
  localStorage.setItem("engine-depth-v2", "16");
  localStorage.setItem("engine-multi-pv", "3");
});

for (const [name, pgn] of Object.entries(GAMES)) {
  await page.goto(BASE);
  await page.getByRole("button", { name: "Paste a game" }).click();
  await page.getByPlaceholder(/Paste your PGN/).fill(pgn);
  await page.getByRole("button", { name: "Review my game" }).click();
  await page.waitForFunction(
    () => /ccuracy|how the game went/i.test(document.querySelector("[aria-live=polite]")?.textContent ?? ""),
    null,
    { timeout: 120_000 }
  );
  const id = new URL(page.url()).searchParams.get("game");
  const gameEval = await page.evaluate(async (id) => {
    const db = await new Promise((r) => {
      const q = indexedDB.open("eval-cache");
      q.onsuccess = () => r(q.result);
    });
    const e = await new Promise((r) => {
      const q = db.transaction("evals").objectStore("evals").get(id);
      q.onsuccess = () => r(q.result);
    });
    return e.gameEval;
  }, id);
  // Keep only what the coach reads; short lines keep the files small.
  const slim = {
    accuracy: gameEval.accuracy,
    settings: gameEval.settings,
    positions: gameEval.positions.map((p) => ({
      lines: p.lines.map((l) => ({
        pv: l.pv.slice(0, 6),
        cp: l.cp,
        mate: l.mate,
        depth: l.depth,
        multiPv: l.multiPv,
      })),
    })),
  };
  fs.writeFileSync(
    path.join(OUT, `${name}.json`),
    JSON.stringify({ pgn, gameEval: slim }, null, 1) + "\n"
  );
  console.log(`recorded ${name} (${slim.positions.length} positions)`);
}
await browser.close();
