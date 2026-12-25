// Bring-your-own-AI client. Everything stays in the user's browser: the key is kept in
// localStorage and sent only to the provider the user picked.

export type AiProtocol = "openai" | "anthropic" | "gemini";

export interface AiProvider {
  id: string;
  name: string;
  protocol: AiProtocol;
  baseUrl: string;
  defaultModel: string;
  needsKey: boolean;
  keyUrl?: string;
  help: string;
  steps?: string[]; // shown as a numbered list for beginners
}

export const AI_PROVIDERS: AiProvider[] = [
  {
    id: "gemini",
    name: "Gemini (Google): free, easiest to set up",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-3.5-flash-lite",
    needsKey: true,
    keyUrl: "https://aistudio.google.com/apikey",
    help: "Google gives you a free key. It takes about two minutes.",
    steps: [
      "Open Google AI Studio with the button below and sign in with any Google account.",
      'Press "Create API key" and copy the key.',
      'Paste it below and press "Save & test".',
    ],
  },
  {
    id: "ollama",
    name: "Ollama (free, runs on your computer)",
    protocol: "openai",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.1",
    needsKey: false,
    keyUrl: "https://ollama.com/download",
    help: "For people comfortable with a terminal. Install Ollama, run `ollama pull llama3.1`, and start it with OLLAMA_ORIGINS=* so this page can talk to it. No key, no cost.",
  },
  {
    id: "openai",
    name: "ChatGPT (OpenAI)",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    needsKey: true,
    keyUrl: "https://platform.openai.com/api-keys",
    help: "Create an API key in your OpenAI account.",
  },
  {
    id: "anthropic",
    name: "Claude (Anthropic)",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com",
    defaultModel: "claude-haiku-5-5",
    needsKey: true,
    keyUrl: "https://platform.claude.com/settings/keys",
    help: "Create an API key in the Claude Console.",
  },
  {
    id: "openrouter",
    name: "OpenRouter (hundreds of models, some free)",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    needsKey: true,
    keyUrl: "https://openrouter.ai/keys",
    help: "One key for many models, including free ones.",
  },
  {
    id: "custom",
    name: "Other (any OpenAI-compatible server)",
    protocol: "openai",
    baseUrl: "http://localhost:1234/v1",
    defaultModel: "",
    needsKey: false,
    help: "LM Studio, llama.cpp, vLLM, Groq, Together and others speak the same format.",
  },
];

export interface AiSettings {
  providerId: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const STORAGE_KEY = "ai-coach-settings";

export const getProvider = (id: string): AiProvider =>
  AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];

// Gemini first: a free key in a couple of minutes, nothing to install.
export const defaultSettings = (providerId = "gemini"): AiSettings => {
  const p = getProvider(providerId);
  return {
    providerId: p.id,
    baseUrl: p.baseUrl,
    model: p.defaultModel,
    apiKey: "",
  };
};

export const loadAiSettings = (): AiSettings | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AiSettings) : null;
  } catch {
    return null;
  }
};

export const saveAiSettings = (s: AiSettings) =>
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));

export const clearAiSettings = () =>
  window.localStorage.removeItem(STORAGE_KEY);

export const isAiConfigured = (s: AiSettings | null): s is AiSettings =>
  !!s && !!s.model && (!getProvider(s.providerId).needsKey || !!s.apiKey);

// The errors people really meet, in plain words: providers answer with long
// technical text (a free Gemini key runs into its per-minute limit often).
export const plainError = (status: number, message: string): string => {
  const retry = message.match(/retry in ([\d.]+)\s*s/i);
  if (
    status === 401 ||
    status === 403 ||
    /api key not valid|invalid.{0,10}api.?key|incorrect api key|x-api-key/i.test(
      message
    )
  )
    return "Your API key wasn't accepted. Check that you copied all of it.";
  if (status === 429) {
    if (/per.?day|daily/i.test(message))
      return "You've used up today's free AI questions. Try again tomorrow, or pick another model in the settings.";
    if (retry)
      return `That's too many questions in a short time for a free key. Wait ${Math.ceil(Number(retry[1]))} seconds and try again.`;
    if (/quota|billing|credit|insufficient/i.test(message))
      return "Your AI account has run out of credit or free questions.";
    return "That's too many questions in a short time. Wait a minute and try again.";
  }
  if (status === 404 && /model/i.test(message))
    return "This model name isn't known. Pick another model in the settings.";
  if ([500, 502, 503, 504, 529].includes(status))
    return "It's busy right now. Try again in a moment.";
  return `${status}: ${message}`;
};

const readError = async (r: Response) => {
  const text = await r.text();
  let message = text.slice(0, 300);
  try {
    const j = JSON.parse(text);
    message = j.error?.message ?? j.message ?? text;
  } catch {
    // not JSON: keep the text
  }
  return plainError(r.status, message);
};

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  system: string;
  messages: ChatMessage[]; // oldest first, ending with the user's turn
  maxTokens?: number;
  signal?: AbortSignal;
  // Called with the answer so far as it arrives. Without it, the answer
  // comes in one piece.
  onText?: (soFar: string) => void;
}

export interface AskOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
  signal?: AbortSignal;
}

// One question, one answer.
export const askAi = (s: AiSettings, opts: AskOptions): Promise<string> =>
  chatAi(s, {
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
    maxTokens: opts.maxTokens,
    signal: opts.signal,
  });

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

// The text in a whole answer, or in one streamed piece of it.
const textOf = (protocol: AiProtocol, j: Json): string => {
  // OpenRouter and others can report an error in the middle of a stream.
  if (j.error && protocol !== "anthropic")
    throw new Error(j.error.message ?? String(j.error));
  if (protocol === "openai")
    return (
      j.choices?.[0]?.delta?.content ?? j.choices?.[0]?.message?.content ?? ""
    );
  if (protocol === "anthropic") {
    if (j.type === "error") throw new Error(j.error?.message ?? "AI error");
    if (j.type === "content_block_delta") return j.delta?.text ?? "";
    return (j.content ?? [])
      .map((c: Json) => (c.type === "text" ? c.text : ""))
      .join("");
  }
  return (j.candidates?.[0]?.content?.parts ?? [])
    .map((p: Json) => p.text ?? "")
    .join("");
};

// Why the answer stopped, when a server says: "MAX_TOKENS", "SAFETY", …
const stopOf = (j: Json): string | undefined =>
  j.promptFeedback?.blockReason ??
  j.candidates?.[0]?.finishReason ??
  j.choices?.[0]?.finish_reason ??
  j.delta?.stop_reason ??
  j.stop_reason ??
  undefined;

// An empty answer is an error, with the server's reason when it gave one.
const notEmpty = (text: string, stop?: string) => {
  if (text.trim()) return text;
  throw new Error(
    `Empty answer from the AI${stop && stop !== "STOP" ? ` (${stop})` : ""}. Try again, or try another model.`
  );
};

// Reads a server-sent event stream, calling `onData` with each JSON event.
const readEvents = async (r: Response, onData: (j: Json) => void) => {
  const reader = r.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const flush = (block: string) => {
    for (const line of block.split(/\r?\n/)) {
      const data = line.match(/^data:\s?(.*)$/)?.[1];
      if (!data || data === "[DONE]") continue;
      let j: Json;
      try {
        j = JSON.parse(data);
      } catch {
        continue; // a keep-alive or a line we don't know
      }
      onData(j);
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    blocks.forEach(flush);
  }
  flush(buffer + decoder.decode());
};

// fetch, with a plain reason when the server can't be reached at all
// ("Failed to fetch" says nothing to most people). Stopping isn't an error.
const post = async (url: string, init: RequestInit, s: AiSettings) => {
  try {
    return await fetch(url, init);
  } catch (e) {
    if (init.signal?.aborted) throw e;
    const local = /localhost|127\.0\.0\.1/.test(s.baseUrl);
    throw new Error(
      local
        ? "Couldn't reach the AI server on your computer. Is it running, and does it allow this site (for Ollama, start it with OLLAMA_ORIGINS=*)?"
        : "Couldn't reach the AI. Check your internet connection and try again."
    );
  }
};

// A conversation: each provider gets the earlier turns in its own format.
export async function chatAi(
  s: AiSettings,
  opts: ChatOptions
): Promise<string> {
  const { system, messages, maxTokens = 1024, signal, onText } = opts;
  const provider = getProvider(s.providerId);
  const base = s.baseUrl.replace(/\/+$/, "");
  const stream = !!onText;

  let r: Response;
  if (provider.protocol === "openai") {
    r = await post(
      `${base}/chat/completions`,
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          ...(s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: s.model,
          messages: [{ role: "system", content: system }, ...messages],
          ...(stream ? { stream: true } : {}),
        }),
      },
      s
    );
  } else if (provider.protocol === "anthropic") {
    r = await post(
      `${base}/v1/messages`,
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": s.apiKey,
          "anthropic-version": "2023-06-01",
          // Required by Anthropic for calls made directly from a browser.
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: s.model,
          max_tokens: maxTokens,
          system,
          messages,
          ...(stream ? { stream: true } : {}),
        }),
      },
      s
    );
  } else {
    const model = encodeURIComponent(s.model);
    r = await post(
      stream
        ? `${base}/v1beta/models/${model}:streamGenerateContent?alt=sse`
        : `${base}/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": s.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
          // Newer Gemini models think before they answer, and that counts
          // against this limit: leave room, or answers come back cut short or
          // empty. The prompts ask for short answers.
          generationConfig: { maxOutputTokens: maxTokens + 4096 },
        }),
      },
      s
    );
  }
  if (!r.ok) throw new Error(await readError(r));

  // Some servers answer in one piece even when asked to stream.
  const isStream = (r.headers.get("content-type") ?? "").includes(
    "text/event-stream"
  );
  if (!stream || !isStream || !r.body) {
    const j = await r.json();
    const text = notEmpty(textOf(provider.protocol, j), stopOf(j));
    onText?.(text);
    return text;
  }
  let text = "";
  let stop: string | undefined;
  try {
    await readEvents(r, (j) => {
      stop = stopOf(j) ?? stop;
      const piece = textOf(provider.protocol, j);
      if (!piece) return;
      text += piece;
      onText(text);
    });
  } catch (e) {
    // Stopped, or an error the AI sent: as it is. Anything else is the
    // connection giving out halfway.
    if (signal?.aborted || !(e instanceof TypeError)) throw e;
    throw new Error(
      "The connection dropped while the AI was answering. Check your internet connection and try again."
    );
  }
  return notEmpty(text, stop);
}
