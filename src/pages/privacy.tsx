// What the app keeps, what it sends and to whom, in plain words.
// Keep this page in step with the code: a new outside request or a new kind
// of saved data needs a line here.
import { APP_NAME, REPO_URL } from "@/branding";
import { PageTitle } from "@/components/pageTitle";
import BackupCard from "@/components/backupCard";
import { reportProblemUrl } from "@/lib/reportProblem";
import { Box, Button, Link, Stack, Typography } from "@mui/material";
import NextLink from "next/link";
import { ReactNode, useState } from "react";

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <Box component="section" sx={{ mt: 4 }}>
    <Typography variant="h6" component="h2" gutterBottom>
      {title}
    </Typography>
    <Stack gap={1.25} sx={{ color: "text.secondary", lineHeight: 1.65 }}>
      {children}
    </Stack>
  </Box>
);

// Everything this app keeps in the browser for this site.
// Resolves only once each database is really gone. While a page in another
// tab still has one open, the browser waits: `onWaiting` says so.
const deleteDatabase = (name: string, onWaiting: () => void) =>
  new Promise<void>((done, fail) => {
    if (!window.indexedDB) return done(); // storage blocked: nothing kept
    const req = window.indexedDB.deleteDatabase(name);
    req.onsuccess = () => done();
    req.onerror = () => fail(req.error);
    req.onblocked = onWaiting;
  });

const deleteEverything = async (onWaiting: () => void) => {
  // Also tells the app's other tabs to reload (see _app.tsx).
  window.localStorage.clear();
  window.sessionStorage.clear();
  await Promise.all(
    ["eval-cache", "games"].map((name) => deleteDatabase(name, onWaiting))
  );
};

export default function Privacy() {
  const [deleting, setDeleting] = useState<
    "idle" | "working" | "waiting" | "done" | "failed"
  >("idle");

  return (
    <Box sx={{ maxWidth: 680, mx: "auto", px: { xs: 0.5, sm: 2 }, pb: 4 }}>
      <PageTitle title={`${APP_NAME} · Privacy`} />
      <Typography variant="h4" component="h1" gutterBottom>
        Privacy
      </Typography>
      <Typography color="text.secondary" sx={{ lineHeight: 1.65 }}>
        {APP_NAME} has no accounts, no ads, no analytics and no tracking. There
        is no server of ours that receives your games: the app runs in your
        browser, and the chess engine runs on your own device.
      </Typography>

      <Section title="What stays on your device">
        <Typography>
          Everything the app remembers is saved in this browser, on this device
          only:
        </Typography>
        <Box component="ul" sx={{ m: 0, pl: 3 }}>
          <li>your reviewed games, their analysis and your saved games;</li>
          <li>
            your coach stats, Roadmap progress, practice puzzles and streak;
          </li>
          <li>the usernames and names you told the app are yours;</li>
          <li>your settings, and your AI key if you added one.</li>
        </Box>
        <Typography>
          We can&apos;t see any of it, and it isn&apos;t backed up anywhere. If
          you clear this site&apos;s data in your browser, or use another
          browser or device, it&apos;s not there, unless you keep a backup:
        </Typography>
        <BackupCard />
      </Section>

      <Section title="What is sent, and to whom">
        <Typography>
          <strong>Lichess and Chess.com:</strong> when you enter a username or
          open a game link, the app asks Lichess or Chess.com for that
          player&apos;s public games. They receive the username, like any visit
          to their site.
        </Typography>
        <Typography>
          <strong>Chess.com profile pictures:</strong> when you open a game
          played on Chess.com (including a pasted game or a shared link), the
          app asks Chess.com for both players&apos; profile pictures, so
          Chess.com receives both names and loads the pictures from its own
          servers.
        </Typography>
        <Typography>
          <strong>Your AI provider, only if you add one:</strong> AI
          explanations are optional. If you add a key, the app sends the
          position, the moves, and the game&apos;s details (ratings and result,
          but never anyone&apos;s name) to the provider you picked (Google,
          Anthropic, OpenAI, OpenRouter, or Ollama on your own computer),
          together with your key. When you ask a question in a chat (on the
          Coach page, or about the game you&apos;re reviewing), it sends your
          question and a summary of the engine&apos;s review (stats, mistakes
          and their moves, clock times, openings), without anyone&apos;s name.
          Nothing else gets it. That provider&apos;s own privacy policy applies
          to what you send them. Without a key, nothing is sent to any AI.
        </Typography>
        <Typography>
          <strong>Icons:</strong> some icons are loaded from Iconify, which
          receives only the icon&apos;s name.
        </Typography>
        <Typography>
          <strong>Hosting:</strong> the site is hosted on GitHub Pages. Like any
          website host, GitHub sees the request for each page, including your IP
          address.
        </Typography>
        <Typography>
          <strong>Links you share:</strong> a share link holds the game itself
          in the address, so anyone you send it to can see the moves and the
          player names. The game sits after the &ldquo;#&rdquo;, a part of the
          address browsers never send to any server, so GitHub (and any app that
          shows a preview of the link) doesn&apos;t receive it.
        </Typography>
      </Section>

      <Section title="Reporting a problem">
        <Typography>
          &ldquo;Report a problem&rdquo; opens a new public issue on GitHub,
          filled in with the app&apos;s version, your browser and screen size,
          and the page you were on. Nothing is sent until you submit it
          yourself, and you can edit or remove anything first.
        </Typography>
      </Section>

      <Section title="Delete everything">
        <Typography>
          This removes all of the app&apos;s data from this browser: games,
          reviews, progress, settings and your AI key. It can&apos;t be undone,
          except from a backup you downloaded.
        </Typography>
        <Box>
          {deleting === "done" ? (
            <Typography color="success.main" fontWeight={600}>
              Done. Everything the app kept in this browser is deleted.
            </Typography>
          ) : deleting === "waiting" ? (
            <Typography color="warning.main" fontWeight={600}>
              Almost done: your saved games will be deleted as soon as the
              app&apos;s other tabs are closed. Close them now.
            </Typography>
          ) : deleting === "failed" ? (
            <Typography color="error.main" fontWeight={600}>
              This browser wouldn&apos;t delete your saved games. Your other
              data is deleted. Close the app&apos;s other tabs and try again.
            </Typography>
          ) : (
            <Button
              variant="outlined"
              color="error"
              disabled={deleting === "working"}
              onClick={async () => {
                if (
                  !window.confirm(
                    "Delete all your games, reviews, progress and settings from this browser? This cannot be undone."
                  )
                )
                  return;
                setDeleting("working");
                // Other tabs reload and let go within a moment; only say
                // "close them" if they don't.
                let wait: ReturnType<typeof setTimeout> | undefined;
                try {
                  await deleteEverything(() => {
                    wait ??= setTimeout(() => setDeleting("waiting"), 1500);
                  });
                  setDeleting("done");
                } catch {
                  setDeleting("failed");
                } finally {
                  clearTimeout(wait);
                }
              }}
            >
              Delete all my data
            </Button>
          )}
        </Box>
      </Section>

      <Typography color="text.secondary" sx={{ mt: 5, fontSize: "0.875rem" }}>
        The app is open source, so all of this can be checked in{" "}
        <Link href={REPO_URL} target="_blank" rel="noopener noreferrer">
          its code
        </Link>
        . Questions?{" "}
        <Link
          href="#"
          onClick={(e) => {
            e.preventDefault();
            window.open(
              reportProblemUrl("/privacy"),
              "_blank",
              "noopener,noreferrer"
            );
          }}
        >
          Ask on GitHub
        </Link>{" "}
        or go back to{" "}
        <Link component={NextLink} href="/">
          reviewing a game
        </Link>
        .
      </Typography>
    </Box>
  );
}
