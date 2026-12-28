import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { buildBackup, hasProgress, restoreBackup } from "@/lib/backup";
import rows from "@/data/starterPuzzles.json";
import { moveBefore } from "@/lib/practice";
import { practiceVoice } from "@/lib/practiceVoice";
import { newNotes } from "@/lib/reviewVoice";
import {
  loadStarters,
  pickStarter,
  readStarter,
  recordStarter,
  Starter,
  starterLevel,
  starterPuzzle,
} from "@/lib/starters";

const all = rows.map(readStarter);
const DAY = 24 * 60 * 60 * 1000;
const srs = () => JSON.parse(localStorage.getItem("practice-srs") ?? "{}");
const make = (id: string, rating: number, kinds: string[] = []): Starter => ({
  ...all[0],
  id,
  rating,
  kinds,
});
const steps = (s: Starter) =>
  Array.from({ length: s.moves.length / 2 }, (_, i) => starterPuzzle(s, i));
const uci = (m: string) => ({
  from: m.slice(0, 2),
  to: m.slice(2, 4),
  promotion: m[4],
});

describe("the ready-made puzzles", () => {
  it("are legal from start to finish, and yours to end", async () => {
    expect(await loadStarters()).toEqual(all);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) {
      const game = new Chess(s.fen);
      s.moves.forEach((m) => game.move(uci(m)));
      expect(s.moves.length % 2).toBe(0);
      expect(s.moves.length).toBeLessThanOrEqual(6);
      expect(s.rating).toBeGreaterThan(0);
      // Called a mate only if it ends in one.
      expect(game.isCheckmate(), s.id).toBe(s.kinds.includes("mate"));
    }
  });

  it("start after the opponent's move, and go on after their answer", () => {
    for (const s of all) {
      const puzzles = steps(s);
      puzzles.forEach((p, i) => {
        expect(moveBefore(p)?.lan).toBe(s.moves[i * 2]);
        expect(p.error.goodMoves).toEqual([s.moves[i * 2 + 1]]);
        expect(p.error.color).toBe(puzzles[0].error.color);
        expect(p.last).toBe(i === puzzles.length - 1);
      });
    }
  });

  it("are never talked about as your own mistakes", () => {
    for (const s of all)
      steps(s).forEach((p, turn) => {
        const voice = practiceVoice(p, newNotes(), turn);
        const move = new Chess(p.error.fenBefore).move(
          uci(p.error.goodMoves[0])
        );
        const said = [
          voice.ask(),
          voice.hint(1),
          voice.hint(2),
          voice.solved(move, false),
          voice.solved(move, true),
          voice.shown(),
        ].join(" ");
        expect(said).not.toMatch(
          /(in|from) the game|your game|you (did|played|moved|took)|better than|undefined|\{/i
        );
        if (!/#/.test(move.san)) expect(said).not.toContain("Checkmate!");
      });
  }, 60_000);
});

describe("how hard they are", () => {
  it("starts at your rating, else at an easy level", () => {
    expect(starterLevel()).toEqual({ level: 1000, known: false });
    localStorage.setItem("roadmap-rating", "1500");
    expect(starterLevel()).toEqual({ level: 1500, known: true });
  });

  it("goes gently up when you solve them and down when you don't", () => {
    recordStarter("lichess:1", "solved");
    expect(starterLevel().level).toBe(1030);
    recordStarter("lichess:2", "helped");
    expect(starterLevel().level).toBe(1030);
    recordStarter("lichess:3", "missed");
    expect(starterLevel().level).toBe(970);
    // Seen before: no news about your level.
    recordStarter("lichess:3", "solved");
    expect(starterLevel().level).toBe(970);
    // A rating learned later beats a level found by trying.
    localStorage.setItem("roadmap-rating", "1500");
    expect(starterLevel().level).toBe(1500);
  });
});

describe("which one comes next", () => {
  const many = Array.from({ length: 40 }, (_, i) => make(`p${i}`, i * 50));

  it("one near your level that you haven't seen", () => {
    recordStarter("p20", "solved");
    for (let i = 0; i < 50; i++) {
      const next = pickStarter(many, { done: ["p21"], turn: 1 });
      expect(["p20", "p21"]).not.toContain(next?.id);
      expect(Math.abs((next?.rating ?? 0) - 1030)).toBeLessThanOrEqual(300);
    }
  });

  it("a missed one once it's due, but not one you solved", () => {
    recordStarter("p1", "missed");
    recordStarter("p2", "solved");
    expect(srs().p2.due).toBeGreaterThan(Date.now() + 30 * DAY);
    const next = () => pickStarter(many, { done: [], turn: 1 })?.id;
    expect(next()).not.toBe("p1");
    const saved = srs();
    saved.p1.due = saved.p2.due = Date.now() - 1;
    localStorage.setItem("practice-srs", JSON.stringify(saved));
    expect(next()).toBe("p1");
  });

  it("starts over when you've seen them all", () => {
    many.forEach((s) => recordStarter(s.id, "solved"));
    expect(pickStarter(many, { done: [], turn: 1 })).toBeDefined();
    expect(pickStarter([], { done: [], turn: 1 })).toBeUndefined();
  });
});

it("backups bring your level back, and old ones without it still work", async () => {
  recordStarter("lichess:1", "solved");
  expect(await hasProgress()).toBe(true);
  const backup = await buildBackup();
  localStorage.clear();
  await restoreBackup(backup);
  expect(starterLevel().level).toBe(1030);
  expect(srs()).toHaveProperty("lichess:1");

  delete backup.localStorage["starter-level"];
  delete backup.localStorage["practice-srs"];
  await restoreBackup(backup);
  expect(starterLevel().level).toBe(1000);
});
