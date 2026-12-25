import { afterEach, describe, expect, it, vi } from "vitest";
import { chatAi, defaultSettings } from "@/lib/ai";
import {
  buildCoachProfile,
  buildGameProfile,
  chatSystem,
  gameChatSystem,
  gameMoveLinks,
  splitAnswer,
} from "@/lib/coachChat";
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
    expect(profile.text).toMatch(/^- \d{4}-\d\d-\d\d, .*played White, loss/m);
    expect(profile.text).toMatch(
      /^M1: in the \d{4}-\d\d-\d\d game as White, 5\. Nxf7, blunder, opening, lost 34% win chance, best was Bxf7\+, punished 2 opponent moves later/m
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
    // Games go by date: a number like "G7" got written back to the student.
    expect(profile.text).not.toMatch(/\bG\d/);
  });

  it("calls a one-move threat what it is, not a calculation problem", () => {
    expect(profile.text).toMatch(
      /lost material on the opponent's very next move \(a one-move threat they missed: not a calculation problem\)/
    );
  });
});

describe("the clock facts", () => {
  // The trap games again, as 1-minute games moved at about a second a move.
  const bulletRecords = () => {
    const { game } = load("trapMate");
    const sans = game.history();
    const left = { w: 60, b: 60 };
    const moves = sans
      .map((san, i) => {
        const c = i % 2 ? "b" : "w";
        left[c] -= i < 2 ? 0 : 1 + (i % 3);
        return `${i % 2 ? "" : `${i / 2 + 1}. `}${san} {[%clk 0:00:${String(left[c]).padStart(2, "0")}]}`;
      })
      .join(" ");
    return records().map((r) => ({
      ...r,
      timeControl: "60",
      pgn: `[White "Gus"]\n[Black "Hal"]\n[Result "0-1"]\n[TimeControl "60"]\n\n${moves} 0-1`,
    }));
  };

  it("in bullet, gives no count of quick moves, and the card's verdict", () => {
    const recs = bulletRecords();
    const text = buildCoachProfile({
      records: recs,
      stats: computeStats(recs)!,
    }).text;
    expect(text).toMatch(/^Bullet, 3 games with clock times/m);
    expect(text).toMatch(/quick moves say nothing here/);
    expect(text).not.toMatch(/on quick moves/);
    expect(text).toMatch(/The clock card tells the student: |Too few games/);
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

describe("answers that stream in", () => {
  // The body arrives in pieces that cut events in half, as networks do.
  const sse = (events: unknown[], cuts = 7) => {
    const text = events
      .map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`)
      .join("");
    const chunks: string[] = [];
    for (let i = 0; i < text.length; i += cuts)
      chunks.push(text.slice(i, i + cuts));
    return new Response(
      new ReadableStream({
        start(c) {
          chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x)));
          c.close();
        },
      }),
      { headers: { "content-type": "text/event-stream" } }
    );
  };
  const run = async (providerId: string, res: Response) => {
    const urls: string[] = [];
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      urls.push(url);
      bodies.push(JSON.parse(String(init.body)));
      return res;
    });
    const seen: string[] = [];
    const text = await chatAi(
      { ...defaultSettings(providerId), apiKey: "test" },
      {
        system: "S",
        messages: [{ role: "user", content: "Hi" }],
        onText: (t) => seen.push(t),
      }
    );
    return { text, seen, urls, bodies };
  };

  it("Gemini", async () => {
    const part = (text: string) => ({
      candidates: [{ content: { parts: [{ text }] } }],
    });
    const r = await run("gemini", sse([part("You hung "), part("a knight.")]));
    expect(r.text).toBe("You hung a knight.");
    expect(r.seen).toEqual(["You hung ", "You hung a knight."]);
    expect(r.urls[0]).toMatch(/:streamGenerateContent\?alt=sse$/);
  });

  it("OpenAI-style, up to [DONE]", async () => {
    const delta = (content: string) => ({ choices: [{ delta: { content } }] });
    const r = await run(
      "openai",
      sse([
        { choices: [{ delta: { role: "assistant" } }] },
        delta("Two "),
        delta("moves."),
        "[DONE]",
      ])
    );
    expect(r.text).toBe("Two moves.");
    expect(r.bodies[0].stream).toBe(true);
  });

  it("Claude, and its errors", async () => {
    const r = await run(
      "anthropic",
      sse([
        { type: "message_start", message: {} },
        {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "Check " },
        },
        { type: "ping" },
        {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "first." },
        },
        { type: "message_stop" },
      ])
    );
    expect(r.text).toBe("Check first.");
    await expect(
      run(
        "anthropic",
        sse([{ type: "error", error: { message: "Overloaded" } }])
      )
    ).rejects.toThrow("Overloaded");
  });

  it("takes a whole answer when the server doesn't stream", async () => {
    const r = await run(
      "openai",
      new Response(
        JSON.stringify({ choices: [{ message: { content: "Whole." } }] }),
        {
          headers: { "content-type": "application/json" },
        }
      )
    );
    expect(r.text).toBe("Whole.");
    expect(r.seen).toEqual(["Whole."]);
  });
});

describe("the facts about one game", () => {
  it("lists the key moves by ply, with the engine's lines", () => {
    const { game, gameEval } = load("trapMate");
    const p = buildGameProfile({
      game,
      gameEval,
      student: "w",
      watching: false,
      currentPly: 9,
    });
    expect(p.text).toMatch(/^The student played White\.$/m);
    expect(p.text).toMatch(
      /^M9: 5\. Nxf7 by you \(White\), blunder, .*best was Bxf7\+ \(line: Bxf7\+ /m
    );
    expect(p.text).toMatch(/engine's reply line: Qxg2/);
    expect(p.text).toMatch(/On the board now: after 5\. Nxf7 \[M9\]/);
    // Any move can be linked, even one not described.
    expect(p.moves.M2).toEqual({ ply: 2, label: "1... e5" });
  });

  it("keeps the key moves in game order, the move on the board too", () => {
    const { game, gameEval } = load("trapMate");
    const p = buildGameProfile({
      game,
      gameEval,
      student: "w",
      watching: false,
      currentPly: 2,
    });
    const ids = [...p.text.matchAll(/^M(\d+):/gm)].map((m) => Number(m[1]));
    expect(ids).toContain(2);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it("names no one, even in the result", () => {
    const { game, gameEval } = load("trapMate");
    game.setHeader("Termination", "Hal won by checkmate");
    const p = buildGameProfile({
      game,
      gameEval,
      student: "w",
      watching: true,
    });
    expect(p.text).toMatch(/Result: 0-1 \(Black won by checkmate\)/);
    expect(p.text).toMatch(/We don't know which side the student played/);
    expect(p.text).toMatch(/^M9: 5\. Nxf7 by White, blunder/m);
    expect(gameChatSystem(p)).not.toMatch(/Gus|Hal/);
  });

  it("replaces only whole names", () => {
    const { game, gameEval } = load("trapMate");
    game.setHeader("Black", "on");
    game.setHeader("Termination", "on won on time");
    const p = buildGameProfile({
      game,
      gameEval,
      student: "w",
      watching: true,
    });
    expect(p.text).toMatch(/\(Black won Black time\)/);
    expect(p.text).not.toMatch(/wBlack/);
  });

  it("links every move by ply, without the engine", () => {
    const { game } = load("trapMate");
    const links = gameMoveLinks(game);
    expect(Object.keys(links)).toHaveLength(14);
    expect(links.M13).toEqual({ ply: 13, label: "7. Be2" });
    expect(links.M14).toEqual({ ply: 14, label: "7... Nf3#" });
  });
});

describe("when the AI fails", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: string, type = "text/event-stream") =>
    vi.stubGlobal(
      "fetch",
      async () => new Response(body, { headers: { "content-type": type } })
    );
  const ask = (providerId: string) =>
    chatAi(
      { ...defaultSettings(providerId), apiKey: "test" },
      {
        system: "S",
        messages: [{ role: "user", content: "Hi" }],
        onText: () => {},
      }
    );

  it("says why an answer came back empty", async () => {
    reply(
      `data: ${JSON.stringify({ candidates: [{ finishReason: "SAFETY" }] })}\n\n`
    );
    await expect(ask("gemini")).rejects.toThrow(
      /Empty answer from the AI \(SAFETY\)/
    );
    reply(
      JSON.stringify({ promptFeedback: { blockReason: "OTHER" } }),
      "application/json"
    );
    await expect(ask("gemini")).rejects.toThrow(/\(OTHER\)/);
  });

  it("reports an error sent in the middle of a stream", async () => {
    reply(
      `data: ${JSON.stringify({ choices: [{ delta: { content: "Hal" } }] })}\n\n` +
        `data: ${JSON.stringify({ error: { message: "Provider returned error" } })}\n\n`
    );
    await expect(ask("openrouter")).rejects.toThrow("Provider returned error");
  });

  it("gives Gemini room to think before it answers", async () => {
    const bodies: Record<string, any>[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
        }),
        { headers: { "content-type": "application/json" } }
      );
    });
    await chatAi(
      { ...defaultSettings("gemini"), apiKey: "test" },
      {
        system: "S",
        messages: [{ role: "user", content: "Hi" }],
        maxTokens: 300,
      }
    );
    expect(bodies[0].generationConfig.maxOutputTokens).toBeGreaterThan(2000);
  });
});

describe("when the AI can't be reached", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("says so in plain words", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    const ask = (providerId: string) =>
      chatAi(
        { ...defaultSettings(providerId), apiKey: "test" },
        { system: "S", messages: [{ role: "user", content: "Hi" }] }
      );
    await expect(ask("gemini")).rejects.toThrow(/internet connection/);
    await expect(ask("ollama")).rejects.toThrow(/OLLAMA_ORIGINS/);
  });

  it("but stopping isn't an error message", async () => {
    const c = new AbortController();
    vi.stubGlobal("fetch", async () => {
      c.abort();
      throw new DOMException("aborted", "AbortError");
    });
    await expect(
      chatAi(
        { ...defaultSettings("gemini"), apiKey: "test" },
        {
          system: "S",
          messages: [{ role: "user", content: "Hi" }],
          signal: c.signal,
        }
      )
    ).rejects.toThrow("aborted");
  });
});

describe("a connection that drops halfway", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("says so, after passing on what came in", async () => {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(
                new TextEncoder().encode(
                  `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Half" }] } }] })}\n\n`
                )
              );
              setTimeout(() => c.error(new TypeError("network error")), 10);
            },
          }),
          { headers: { "content-type": "text/event-stream" } }
        )
    );
    const seen: string[] = [];
    await expect(
      chatAi(
        { ...defaultSettings("gemini"), apiKey: "test" },
        {
          system: "S",
          messages: [{ role: "user", content: "Hi" }],
          onText: (t) => seen.push(t),
        }
      )
    ).rejects.toThrow(/connection dropped/);
    expect(seen).toEqual(["Half"]);
  });
});
