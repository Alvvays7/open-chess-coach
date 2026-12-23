import { afterEach, describe, expect, it, vi } from "vitest";
import { chatAi, defaultSettings } from "@/lib/ai";
import { buildCoachProfile, chatSystem, splitAnswer } from "@/lib/coachChat";
import { buildRecord, CoachGameRecord, computeStats } from "@/lib/coachHistory";
import { load } from "./fixtures";

afterEach(() => vi.unstubAllGlobals());

// Three of the same trap game, lost by White (Gus) to Hal.
const records = (): CoachGameRecord[] => {
  const { game, gameEval } = load("trapMate");
  return ["a", "b", "c"].map((id, i) => ({
    ...buildRecord(game, gameEval, "w"),
    id,
    savedAt: i,
    confirmed: true,
  }));
};

describe("the facts the AI gets", () => {
  const recs = records();
  const profile = buildCoachProfile({
    records: recs,
    stats: computeStats(recs)!,
    rating: 900,
    goal: 1200,
    ratingSite: "Chess.com rapid",
  });

  it("has the stats, the games and the mistakes, with ids", () => {
    expect(profile.text).toMatch(
      /Reviewed games: 3 \(0 wins, 3 losses, 0 draws\)/
    );
    expect(profile.text).toMatch(/Rating: 900, goal: 1200 \(Chess.com rapid\)/);
    expect(profile.text).toMatch(/^G1: .*played White, loss/m);
    expect(profile.text).toMatch(
      /^M1: G\d, 5\. Nxf7, blunder, opening, lost 34% win chance, best was Bxf7\+, punished 2 opponent moves later/m
    );
    expect(Object.keys(profile.moves)[0]).toBe("M1");
    expect(profile.moves.M1).toMatchObject({
      label: "5. Nxf7",
      opponent: "Hal",
    });
  });

  it("never names the players", () => {
    const sent = chatSystem(profile);
    expect(sent).not.toMatch(/Hal|Gus/);
  });

  it("tells the AI to name only listed moves, by id", () => {
    expect(chatSystem(profile)).toMatch(/Mention only the moves listed below/);
  });
});

describe("move links in the answer", () => {
  const moves = {
    M1: { recordId: "a", ply: 9, label: "5. Nxf7", opponent: "Hal" },
    M2: { recordId: "b", ply: 9, label: "5. Nxf7", opponent: "Hal" },
  };

  it("turns ids into links", () => {
    expect(splitAnswer("Look at 5. Nxf7 [M1]: greedy.", moves)).toEqual([
      "Look at ",
      { id: "M1", move: moves.M1 },
      ": greedy.",
    ]);
  });

  it("reads a list of ids", () => {
    const parts = splitAnswer("Twice [M1, M2].", moves);
    expect(parts.filter((p) => typeof p !== "string")).toHaveLength(2);
  });

  it("keeps the move's name when the link is for another move", () => {
    expect(splitAnswer("After 4. Nxe5 came [M1].", moves)[0]).toBe(
      "After 4. Nxe5 came"
    );
  });

  it("drops ids the AI made up", () => {
    expect(splitAnswer("See [M9] here.", moves)).toEqual(["See", " here."]);
  });
});

describe("a conversation, for each kind of provider", () => {
  const turns = [
    { role: "user" as const, content: "Hi" },
    { role: "assistant" as const, content: "Hello" },
    { role: "user" as const, content: "Why?" },
  ];
  const capture = (reply: unknown) => {
    const sent: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(reply), { status: 200 });
    });
    return sent;
  };

  it("Gemini: the coach's turns are the model's", async () => {
    const sent = capture({
      candidates: [{ content: { parts: [{ text: "Because." }] } }],
    });
    const s = { ...defaultSettings("gemini"), apiKey: "test" };
    expect(await chatAi(s, { system: "S", messages: turns })).toBe("Because.");
    expect(sent[0].body.contents).toEqual([
      { role: "user", parts: [{ text: "Hi" }] },
      { role: "model", parts: [{ text: "Hello" }] },
      { role: "user", parts: [{ text: "Why?" }] },
    ]);
    expect(sent[0].body.systemInstruction).toEqual({ parts: [{ text: "S" }] });
  });

  it("OpenAI-style: the system message comes first", async () => {
    const sent = capture({ choices: [{ message: { content: "Because." } }] });
    const s = { ...defaultSettings("openai"), apiKey: "test" };
    await chatAi(s, { system: "S", messages: turns });
    expect(sent[0].body.messages).toEqual([
      { role: "system", content: "S" },
      ...turns,
    ]);
  });

  it("Claude: the system prompt goes on its own", async () => {
    const sent = capture({ content: [{ type: "text", text: "Because." }] });
    const s = { ...defaultSettings("anthropic"), apiKey: "test" };
    await chatAi(s, { system: "S", messages: turns });
    expect(sent[0].body).toMatchObject({ system: "S", messages: turns });
  });
});
