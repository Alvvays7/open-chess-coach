// A chat with the AI coach about facts the page already has: the Coach
// page's games, or the game being reviewed. Answers stream in as they're
// written, and move ids in them become links.
import CoachText from "@/components/coachText";
import {
  AiSettings,
  ChatMessage,
  chatAi,
  getProvider,
  isAiConfigured,
  loadAiSettings,
} from "@/lib/ai";
import { ChatMove, splitAnswer } from "@/lib/coachChat";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { ReactNode, SyntheticEvent, useEffect, useRef, useState } from "react";

// Who gets the facts, in a few words.
const providerName = (s: AiSettings) => {
  const id = getProvider(s.providerId).id;
  if (id === "custom") return "your AI server";
  if (id === "ollama") return "Ollama on your computer";
  return getProvider(s.providerId).name.split(/[(:]/)[0].trim();
};

// Earlier turns sent with each question: enough to follow up, small enough
// for free keys. Odd, so it starts with a question.
const KEEP_TURNS = 9;

const moveLabel = (m: ChatMove) =>
  m.opponent ? `${m.label} vs ${m.opponent}` : m.label;

export interface ChatBoxProps {
  title: ReactNode;
  titleId: string;
  system: () => string; // built when a question is sent
  moves: Record<string, ChatMove>;
  suggestions: string[];
  noKeyText: string; // what the chat does, shown until there's a key
  sentWhat: string; // "Your stats and mistakes go to …"
  // Opens a move named in an answer; without it, moves link to the review.
  onOpenMove?: (m: ChatMove) => void;
}

export default function ChatBox({
  title,
  titleId,
  system,
  moves,
  suggestions,
  noKeyText,
  sentWhat,
  onOpenMove,
}: ChatBoxProps) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState<string>(); // the answer coming in
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [cut, setCut] = useState(false); // the error came partway through
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () => setSettings(loadAiSettings());
    load();
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("storage", load);
      abort.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (messages.length > 1 || draft)
      endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, busy, draft]);

  const ready = isAiConfigured(settings);

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || busy || !isAiConfigured(settings)) return;
    const history: ChatMessage[] = [...messages, { role: "user", content: q }];
    setMessages(history);
    setInput("");
    setError(undefined);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    let soFar = "";
    try {
      const answer = await chatAi(settings, {
        system: system(),
        messages: history.slice(-KEEP_TURNS),
        maxTokens: 700,
        signal: controller.signal,
        onText: (t) => {
          soFar = t;
          setDraft(t);
        },
      });
      setMessages([...history, { role: "assistant", content: answer.trim() }]);
    } catch (e) {
      if (soFar.trim()) {
        // Stopped halfway, or the connection dropped: keep what was
        // written, and say why it ends there.
        setMessages([
          ...history,
          { role: "assistant", content: `${soFar.trim()} …` },
        ]);
        if (!controller.signal.aborted) {
          setCut(true);
          setError(e instanceof Error ? e.message : String(e));
        }
      } else {
        // Take the question back, so the next one keeps the turns in order.
        setMessages(messages);
        setInput(q);
        setCut(false);
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setDraft(undefined);
      setBusy(false);
      abort.current = null;
    }
  };

  const onSubmit = (e: SyntheticEvent) => {
    e.preventDefault();
    void send(input);
  };

  const asked = new Set(messages.map((m) => m.content));
  const open = suggestions.filter((s) => !asked.has(s));

  const answer = (text: string, key: number | string) => (
    <Typography
      key={key}
      component="div"
      fontSize="0.95rem"
      lineHeight={1.7}
      data-testid="coach-answer"
    >
      {splitAnswer(text, moves).map((part, j) => {
        if (typeof part === "string") return <CoachText key={j} text={part} />;
        const sx = { ml: 0.5, mr: 0.25, verticalAlign: "baseline" };
        return onOpenMove ? (
          <Chip
            key={j}
            clickable
            size="small"
            variant="outlined"
            label={moveLabel(part.move)}
            onClick={() => onOpenMove(part.move)}
            sx={sx}
          />
        ) : (
          <Chip
            key={j}
            component={NextLink}
            href={`/?review=${encodeURIComponent(part.move.recordId ?? "")}&ply=${part.move.ply}`}
            clickable
            size="small"
            variant="outlined"
            label={moveLabel(part.move)}
            sx={sx}
          />
        );
      })}
    </Typography>
  );

  return (
    <>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
      >
        {title ? (
          <Typography variant="subtitle1" gutterBottom id={titleId}>
            {title}
          </Typography>
        ) : (
          <span />
        )}
        {messages.length > 0 && !busy && (
          <Button
            size="small"
            color="inherit"
            onClick={() => {
              setMessages([]);
              setError(undefined);
            }}
          >
            New chat
          </Button>
        )}
      </Stack>

      {!ready ? (
        <>
          <Typography fontSize="0.95rem" mb={1.5}>
            {noKeyText} This needs an AI key: Google&apos;s Gemini key is free
            and takes about two minutes.
          </Typography>
          <Button
            component={NextLink}
            href="/ai-settings"
            variant="outlined"
            size="small"
          >
            Set up the AI coach
          </Button>
        </>
      ) : (
        <>
          <Stack spacing={1.5} role="log" aria-label="Chat with your coach">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <Box
                  key={i}
                  sx={{
                    alignSelf: "flex-end",
                    maxWidth: "85%",
                    px: 1.5,
                    py: 1,
                    borderRadius: "14px",
                    borderBottomRightRadius: "4px",
                    bgcolor: "action.selected",
                  }}
                >
                  <Typography fontSize="0.95rem" whiteSpace="pre-wrap">
                    {m.content}
                  </Typography>
                </Box>
              ) : (
                answer(m.content, i)
              )
            )}
            {draft && answer(draft, "draft")}
            {busy && (
              <Stack direction="row" spacing={1} alignItems="center">
                {!draft && (
                  <>
                    <CircularProgress size={16} />
                    <Typography fontSize="0.875rem" color="text.secondary">
                      Your coach is thinking…
                    </Typography>
                  </>
                )}
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => abort.current?.abort()}
                >
                  Stop
                </Button>
              </Stack>
            )}
            <div ref={endRef} />
          </Stack>

          {error && (
            <Alert severity="error" sx={{ mt: 1.5, wordBreak: "break-word" }}>
              {cut ? "The answer stopped partway: " : "The AI didn't answer: "}
              {error}{" "}
              <Link component={NextLink} href="/ai-settings" color="inherit">
                Check your AI coach settings
              </Link>
            </Alert>
          )}

          {!busy && open.length > 0 && (
            <Stack
              direction="row"
              flexWrap="wrap"
              gap={1}
              mt={messages.length ? 1.5 : 0}
            >
              {open.map((s) => (
                <Chip key={s} label={s} onClick={() => void send(s)} />
              ))}
            </Stack>
          )}

          <Box
            component="form"
            onSubmit={onSubmit}
            sx={{ display: "flex", gap: 1, mt: 1.5, alignItems: "flex-end" }}
          >
            <TextField
              fullWidth
              multiline
              maxRows={4}
              size="small"
              placeholder="Ask a question…"
              slotProps={{ htmlInput: { "aria-label": "Your question" } }}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
            />
            <Button
              type="submit"
              variant="contained"
              disabled={busy || !input.trim()}
            >
              Send
            </Button>
          </Box>
          <Typography fontSize="0.8rem" color="text.secondary" mt={1}>
            {sentWhat} go to {providerName(settings)}, never anyone&apos;s name.
            The coach only uses facts from the engine&apos;s review. The chat
            isn&apos;t saved.
          </Typography>
        </>
      )}
    </>
  );
}
