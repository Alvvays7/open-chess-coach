import { afterEach, describe, expect, it, vi } from "vitest";
import { getChessComUserRecentGames } from "@/lib/chessCom";
import { fetchMyGames } from "@/lib/myAccounts";
import { UserNotFoundError } from "@/lib/helpers";

const API = "https://api.chess.com/pub/player/kit/games";
const game = (i: number, rules = "chess") => ({
  uuid: `g${i}`,
  url: `https://www.chess.com/game/live/${i}`,
  pgn: `[Result "1-0"]\n\n1. e4 e5 1-0`,
  end_time: 1_600_000_000 + i,
  rules,
  time_control: "600",
  white: { username: "Kit", rating: 1200 },
  black: { username: "Ann", rating: 1210 },
});

// A fake Chess.com: `months` maps "2023/07" to that month's games.
const fakeChessCom = (months: Record<string, unknown[]> | null) => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    const json = (status: number, body: unknown) =>
      ({ status, json: async () => body }) as Response;
    if (!months) return json(404, { message: "not found" });
    if (url === `${API}/archives`)
      return json(200, {
        archives: Object.keys(months).map((m) => `${API}/${m}`),
      });
    const m = url.replace(`${API}/`, "");
    return json(200, { games: months[m] });
  });
  return calls;
};

afterEach(() => vi.unstubAllGlobals());

describe("Chess.com games", () => {
  it("finds the games of someone who last played long ago", async () => {
    fakeChessCom({ "2023/06": [game(1)], "2023/07": [game(2), game(3)] });
    const games = await getChessComUserRecentGames(" Kit ");
    expect(games.map((g) => g.id)).toEqual(["g3", "g2", "g1"]);
  });

  it("stops once it has 50 games, newest first", async () => {
    const many = Array.from({ length: 60 }, (_, i) => game(100 + i));
    const calls = fakeChessCom({ "2026/10": [game(1)], "2026/11": many });
    const games = await getChessComUserRecentGames("kit");
    expect(games).toHaveLength(50);
    expect(games[0].id).toBe("g159");
    expect(calls).not.toContain(`${API}/2026/10`);
  });

  it("leaves out variants", async () => {
    fakeChessCom({ "2026/11": [game(1), game(2, "chess960")] });
    expect((await getChessComUserRecentGames("kit")).map((g) => g.id)).toEqual([
      "g1",
    ]);
  });

  it("says when the player doesn't exist", async () => {
    fakeChessCom(null);
    await expect(getChessComUserRecentGames("kit")).rejects.toBeInstanceOf(
      UserNotFoundError
    );
  });

  it("follows only links to Chess.com's own API", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      return {
        status: 200,
        json: async () => ({ archives: ["https://evil.example/x"], games: [] }),
      } as Response;
    });
    expect(await getChessComUserRecentGames("kit")).toEqual([]);
    expect(calls).toEqual([`${API}/archives`]);
  });
});

// Chess.com can hand out an old copy of your games after you play.
describe("a game Chess.com hasn't shared yet", () => {
  const now = () => Math.floor(Date.now() / 1000);
  const fake = (listed: number, stats: () => unknown) =>
    vi.stubGlobal("fetch", async (url: string) => {
      const json = (body: unknown) =>
        ({ status: 200, json: async () => body }) as Response;
      if (url.endsWith("/stats")) return json(stats());
      if (url.endsWith("/archives"))
        return json({ archives: [`${API}/2026/12`] });
      return json({ games: [{ ...game(1), end_time: listed }] });
    });
  const onItsWay = async () =>
    (await fetchMyGames({ chesscom: "Kit" })).onItsWay;
  const last = (date: number) => ({ chess_blitz: { last: { date } } });

  it("is noticed when your stats are newer than the list", async () => {
    fake(now() - 600, () => last(now() - 60));
    expect(await onItsWay()).toBe(true);
  });

  it("isn't claimed when the list has your latest game", async () => {
    const t = now() - 600;
    fake(t, () => last(t + 2));
    expect(await onItsWay()).toBe(false);
  });

  it("isn't waited for after a day", async () => {
    fake(now() - 5 * 86400, () => last(now() - 2 * 86400));
    expect(await onItsWay()).toBe(false);
  });

  it("never costs you your games when stats can't be read", async () => {
    fake(now() - 600, () => {
      throw new Error("down");
    });
    const r = await fetchMyGames({ chesscom: "Kit" });
    expect(r.games).toHaveLength(1);
    expect(r.onItsWay).toBe(false);
  });
});
