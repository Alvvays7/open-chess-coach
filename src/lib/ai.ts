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

const readError = async (r: Response) => {
  const text = await r.text();
  try {
    const j = JSON.parse(text);
    return `${r.status}: ${j.error?.message ?? j.message ?? text}`;
  } catch {
    return `${r.status}: ${text.slice(0, 300)}`;
  }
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

// A conversation: each provider gets the earlier turns in its own format.
export async function chatAi(
  s: AiSettings,
  opts: ChatOptions
): Promise<string> {
  const { system, messages, maxTokens = 1024, signal } = opts;
  const provider = getProvider(s.providerId);
  const base = s.baseUrl.replace(/\/+$/, "");

  if (provider.protocol === "openai") {
    const r = await fetch(`${base}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: s.model,
        messages: [{ role: "system", content: system }, ...messages],
      }),
    });
    if (!r.ok) throw new Error(await readError(r));
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? "";
  }

  if (provider.protocol === "anthropic") {
    const r = await fetch(`${base}/v1/messages`, {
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
      }),
    });
    if (!r.ok) throw new Error(await readError(r));
    const j = await r.json();
    return (j.content ?? [])
      .map((c: { type: string; text?: string }) =>
        c.type === "text" ? c.text : ""
      )
      .join("");
  }

  const r = await fetch(
    `${base}/v1beta/models/${encodeURIComponent(s.model)}:generateContent`,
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
        generationConfig: { maxOutputTokens: maxTokens },
      }),
    }
  );
  if (!r.ok) throw new Error(await readError(r));
  const j = await r.json();
  return (j.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("");
}
