import CoachText from "@/components/coachText";
import {
  AiSettings,
  ChatMessage,
  chatAi,
  getProvider,
  isAiConfigured,
  loadAiSettings,
} from "@/lib/ai";
import {
  buildCoachProfile,
  chatSystem,
  splitAnswer,
  SUGGESTIONS,
} from "@/lib/coachChat";
import { CoachGameRecord, CoachStats } from "@/lib/coachHistory";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { SyntheticEvent, useEffect, useMemo, useRef, useState } from "react";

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

export default function CoachChat({
  records,
  stats,
  rating,
  goal,
  ratingSite,
}: {
  records: CoachGameRecord[];
  stats: CoachStats;
  rating?: number;
  goal?: number;
  ratingSite?: string;
}) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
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

  const profile = useMemo(
    () => buildCoachProfile({ records, stats, rating, goal, ratingSite }),
    [records, stats, rating, goal, ratingSite]
  );

  useEffect(() => {
    if (messages.length > 1)
      endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages.length, busy]);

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
    try {
      const answer = await chatAi(settings, {
        system: chatSystem(profile),
        messages: history.slice(-KEEP_TURNS),
        maxTokens: 700,
        signal: controller.signal,
      });
      setMessages([
        ...history,
        { role: "assistant", content: answer.trim() || "(no answer)" },
      ]);
    } catch (e) {
      // Take the question back, so the next one keeps the turns in order.
      setMessages(messages);
      setInput(q);
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const onSubmit = (e: SyntheticEvent) => {
    e.preventDefault();
    void send(input);
  };

  const asked = new Set(messages.map((m) => m.content));
  const suggestions = SUGGESTIONS.filter((s) => !asked.has(s));

  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, mb: 3 }}
      component="section"
      aria-labelledby="chat-title"
    >
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
      >
        <Typography variant="subtitle1" gutterBottom id="chat-title">
          Ask your coach
        </Typography>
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
            Ask things like &ldquo;What am I doing wrong?&rdquo; and get answers
            from your own games, with the moves to look at. This needs an AI
            key: Google&apos;s Gemini key is free and takes about two minutes.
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
                <Typography
                  key={i}
                  component="div"
                  fontSize="0.95rem"
                  lineHeight={1.7}
                  data-testid="coach-answer"
                >
                  {splitAnswer(m.content, profile.moves).map((part, j) =>
                    typeof part === "string" ? (
                      <CoachText key={j} text={part} />
                    ) : (
                      <Chip
                        key={j}
                        component={NextLink}
                        href={`/?review=${encodeURIComponent(part.move.recordId)}&ply=${part.move.ply}`}
                        clickable
                        size="small"
                        variant="outlined"
                        label={`${part.move.label} vs ${part.move.opponent}`}
                        sx={{ ml: 0.5, mr: 0.25, verticalAlign: "baseline" }}
                      />
                    )
                  )}
                </Typography>
              )
            )}
            {busy && (
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={16} />
                <Typography fontSize="0.9rem" color="text.secondary">
                  Your coach is thinking…
                </Typography>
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
            <Alert severity="error" sx={{ mt: 1.5 }}>
              The AI didn&apos;t answer: {error}{" "}
              <Link component={NextLink} href="/ai-settings" color="inherit">
                Check your AI coach settings
              </Link>
            </Alert>
          )}

          {!busy && suggestions.length > 0 && (
            <Stack
              direction="row"
              flexWrap="wrap"
              gap={1}
              mt={messages.length ? 1.5 : 0}
            >
              {suggestions.map((s) => (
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
              placeholder="Ask about your games…"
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
            Your stats and mistakes go to {providerName(settings)}, never your
            opponents&apos; names. The coach only uses facts from the
            engine&apos;s review. The chat isn&apos;t saved.
          </Typography>
        </>
      )}
    </Paper>
  );
}
