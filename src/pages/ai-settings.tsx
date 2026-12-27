import { APP_NAME } from "@/branding";
import { PageTitle } from "@/components/pageTitle";
import {
  AI_PROVIDERS,
  AiSettings,
  askAi,
  clearAiSettings,
  defaultSettings,
  getProvider,
  loadAiSettings,
  saveAiSettings,
} from "@/lib/ai";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  Link,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";

type Status =
  | { kind: "idle" }
  | { kind: "testing" }
  | { kind: "saved" }
  | { kind: "ok"; reply: string }
  | { kind: "error"; message: string };

export default function AiSettingsPage() {
  const [settings, setSettings] = useState<AiSettings>(defaultSettings());
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    const saved = loadAiSettings();
    if (saved) setSettings(saved);
  }, []);

  const provider = getProvider(settings.providerId);
  // Model and server only matter for local or unusual setups.
  const [advanced, setAdvanced] = useState(false);
  const showAdvanced =
    advanced || provider.id === "ollama" || provider.id === "custom";
  const update = (patch: Partial<AiSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    setStatus({ kind: "idle" });
  };

  const handleProvider = (id: string) => {
    const p = getProvider(id);
    update({
      providerId: p.id,
      baseUrl: p.baseUrl,
      model: p.defaultModel,
      apiKey: "",
    });
  };

  // A provider that needs a key can't work without one: say so before
  // sending anything.
  const missingKey = provider.needsKey && !settings.apiKey.trim();
  const keyFirst = () =>
    setStatus({
      kind: "error",
      message: `Paste your ${provider.name.split(" (")[0]} key first${
        provider.keyUrl ? ": the button above shows how to get one" : ""
      }.`,
    });

  const handleSave = () => {
    if (missingKey) return keyFirst();
    saveAiSettings(settings);
    setStatus({ kind: "saved" });
  };

  const handleTest = async () => {
    if (missingKey) return keyFirst();
    setStatus({ kind: "testing" });
    try {
      const reply = await askAi(settings, {
        system: "You are a friendly chess coach. Answer in one short sentence.",
        prompt: "Give a beginner one tip to stop losing pieces.",
        maxTokens: 100,
      });
      if (!reply.trim())
        throw new Error("The AI answered with an empty message.");
      saveAiSettings(settings);
      setStatus({ kind: "ok", reply: reply.trim() });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // A refused key: say so in plain words, keeping the provider's reason.
      const refused = msg.startsWith("Your API key wasn't accepted");
      if ((refused || /^(400|401|403)\b/.test(msg)) && provider.needsKey) {
        setStatus({
          kind: "error",
          message: `${provider.name.split(" (")[0]} didn't accept this key${refused ? "" : ` (${msg})`}. Check you copied the whole key, or make a new one.`,
        });
        return;
      }
      const hint =
        msg === "Failed to fetch" || msg.includes("NetworkError")
          ? provider.id === "ollama"
            ? ". Is Ollama running? Start it with OLLAMA_ORIGINS=* so the browser may reach it."
            : ". The server could not be reached, or it blocks browser requests."
          : "";
      setStatus({ kind: "error", message: msg + hint });
    }
  };

  const handleClear = () => {
    clearAiSettings();
    setSettings(defaultSettings());
    setStatus({ kind: "idle" });
  };

  return (
    <Box sx={{ maxWidth: 640, mx: "auto", px: 2, pb: 6 }}>
      <PageTitle title={`${APP_NAME} · AI Settings`} />

      <Typography variant="h4" component="h1" gutterBottom>
        AI coach settings
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Pick any AI to explain your games. Stockfish decides which moves are
        good or bad; the AI only explains why, in plain words.
      </Typography>
      <Alert severity="info" sx={{ mb: 3 }}>
        Your key is saved only in this browser and is sent only to the provider
        you choose. Nothing goes to our servers.
      </Alert>

      <Stack spacing={2.5}>
        <TextField
          select
          label="AI provider"
          value={settings.providerId}
          onChange={(e) => handleProvider(e.target.value)}
        >
          {AI_PROVIDERS.map((p) => (
            <MenuItem key={p.id} value={p.id}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>

        <Box>
          <Typography variant="body2" color="text.secondary">
            {provider.help}
            {!provider.steps && provider.keyUrl && (
              <>
                {" "}
                <Link
                  href={provider.keyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {provider.needsKey ? "Get a key" : "Download"}
                </Link>
              </>
            )}
          </Typography>
          {provider.steps && (
            <Box
              component="ol"
              sx={{
                pl: 2.5,
                my: 1,
                color: "text.secondary",
                fontSize: "0.875rem",
              }}
            >
              {provider.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </Box>
          )}
          {provider.steps && provider.keyUrl && (
            <Button
              variant="outlined"
              size="small"
              href={provider.keyUrl}
              target="_blank"
              rel="noopener noreferrer"
              endIcon={<Icon icon="mdi:open-in-new" />}
            >
              Get a free key
            </Button>
          )}
        </Box>

        <TextField
          label={provider.needsKey ? "API key" : "API key (optional)"}
          type={showKey ? "text" : "password"}
          value={settings.apiKey}
          onChange={(e) => update({ apiKey: e.target.value.trim() })}
          autoComplete="off"
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={showKey ? "Hide key" : "Show key"}
                    onClick={() => setShowKey((v) => !v)}
                    edge="end"
                  >
                    <Icon icon={showKey ? "mdi:eye-off" : "mdi:eye"} />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />

        <Button
          size="small"
          color="inherit"
          onClick={() => setAdvanced((v) => !v)}
          endIcon={
            <Icon icon={showAdvanced ? "mdi:chevron-up" : "mdi:chevron-down"} />
          }
          sx={{ alignSelf: "flex-start", color: "text.secondary" }}
        >
          Advanced: model and server
        </Button>

        {showAdvanced && (
          <>
            <TextField
              label="Model"
              value={settings.model}
              onChange={(e) => update({ model: e.target.value.trim() })}
              helperText="You can type any model name your provider offers."
            />

            <TextField
              label="Server address"
              value={settings.baseUrl}
              onChange={(e) => update({ baseUrl: e.target.value.trim() })}
              helperText="Leave as is unless you use your own server."
            />
          </>
        )}

        <Stack direction="row" spacing={1.5}>
          <Button
            variant="contained"
            onClick={handleTest}
            disabled={status.kind === "testing"}
          >
            {status.kind === "testing" ? (
              <CircularProgress size={20} />
            ) : (
              "Save & test"
            )}
          </Button>
          <Button variant="outlined" onClick={handleSave}>
            Save
          </Button>
          {settings.apiKey && (
            <Button color="error" onClick={handleClear}>
              Forget key
            </Button>
          )}
        </Stack>

        {status.kind === "saved" && <Alert severity="success">Saved.</Alert>}
        {status.kind === "ok" && (
          <Alert severity="success">
            It works! The coach says: <em>“{status.reply}”</em>
          </Alert>
        )}
        {status.kind === "error" && (
          <Alert severity="error" sx={{ wordBreak: "break-word" }}>
            {status.message}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
