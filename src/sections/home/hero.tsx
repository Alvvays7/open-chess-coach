import { LIFT_ON_HOVER } from "@/theme";
import {
  Alert,
  Box,
  Button,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useState } from "react";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { Icon } from "@iconify/react";
import PgnDropBox from "@/sections/loadGame/pgnDropBox";
import MyGames from "@/sections/loadGame/myGames";
import { useLoadPgn } from "@/sections/analysis/hooks/useLoadPgn";
import { getGameFromPgn } from "@/lib/chess";
import CoachPreview from "./coachPreview";
import CoachAvatar from "@/components/coachAvatar";
import { NAV_ITEMS, SETTINGS_ITEM } from "@/sections/layout/navItems";

const EXAMPLE_PGN = `[Event "Paris Opera"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const POINTS = [
  { icon: "mdi:gift-outline", title: "Free", text: "No account, no paywall." },
  {
    icon: "mdi:shield-lock-outline",
    title: "Private",
    text: "Your games stay on your device.",
  },
  {
    icon: "mdi:source-branch",
    title: "Open source",
    text: "Anyone can read the code.",
  },
];

// What the app does after the first review: the reason to come back.
const AFTER: { href: string; title: string; text: string }[] = [
  {
    href: "/coach",
    title: "Coach",
    text: "Sees all your games and tells you where you lose points, and what to fix first.",
  },
  {
    href: "/practice",
    title: "Practice",
    text: "Every mistake you make comes back as a puzzle, so you don't make it twice.",
  },
  {
    href: "/openings",
    title: "Openings",
    text: "Which openings win you games, and where you go wrong in them.",
  },
  {
    href: "/roadmap",
    title: "Roadmap",
    text: "Find your level and see exactly what to work on next, stage by stage up to 2200.",
  },
];
const iconOf = (href: string) =>
  NAV_ITEMS.find((n) => n.href === href)?.icon ?? "mdi:circle-small";

const card = {
  border: 1,
  borderColor: "divider",
  borderRadius: "14px",
  bgcolor: "background.paper",
};

// Shown after opening a game link this browser can't open.
const MISSING: Record<string, string> = {
  game: "That game was opened in another browser, so it isn't saved here. To send someone a game, open it and use Share → Copy link.",
  broken:
    "That game link seems to be cut off or damaged. Ask for the link again, or paste the game's PGN below.",
  review:
    "That game isn't in your coach stats any more, so I can't open it from there. Pick it from your recent games, or paste its PGN below.",
  saved:
    "That saved game isn't here any more: it may have been deleted. Your other games are on the Saved page.",
  lichess:
    "Couldn't load that game from Lichess. Check the link, or paste the game's PGN below.",
};

export default function Hero() {
  const loadPgn = useLoadPgn();
  const router = useRouter();
  const missing =
    typeof router.query.missing === "string"
      ? MISSING[router.query.missing]
      : undefined;
  // Usernames first; pasting is one click away. A broken link's message
  // says "paste the game's PGN below", so it opens on the paste box.
  const [way, setWay] = useState<"mine" | "paste">(missing ? "paste" : "mine");

  // The review replaces this page in place, so start it at the top.
  const open = (game: Chess, whiteAtBottom?: boolean) => {
    window.scrollTo({ top: 0 });
    return loadPgn(game, whiteAtBottom);
  };
  const openExample = () => open(getGameFromPgn(EXAMPLE_PGN));

  return (
    <Box sx={{ maxWidth: 1080, mx: "auto", pt: { xs: 3, md: 7 }, pb: 6 }}>
      {missing && (
        <Alert
          severity="info"
          onClose={() => router.replace("/", undefined, { shallow: true })}
          sx={{ mb: 3, maxWidth: 640, mx: "auto" }}
        >
          {missing}
        </Alert>
      )}

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) minmax(0, 420px)",
          },
          gap: { xs: 4, md: 6 },
          alignItems: "start",
        }}
      >
        <Stack
          sx={{
            alignItems: { xs: "center", md: "flex-start" },
            textAlign: { xs: "center", md: "left" },
            maxWidth: { xs: 600, md: "none" },
            mx: { xs: "auto", md: 0 },
            width: "100%",
          }}
        >
          <Typography
            component="h1"
            sx={{
              fontSize: { xs: "2rem", md: "2.75rem" },
              fontWeight: 650,
              letterSpacing: "-0.035em",
              lineHeight: 1.1,
              textWrap: "balance",
            }}
          >
            Understand every move you play.
          </Typography>
          <Typography
            color="text.secondary"
            sx={{
              mt: 2,
              mb: 3,
              fontSize: { xs: "1rem", md: "1.1rem" },
              maxWidth: 520,
              lineHeight: 1.55,
              textWrap: "balance",
            }}
          >
            Pick one of your games or paste one, and a coach walks you through
            it: your accuracy, your biggest mistakes, and what to play instead.
            Stockfish runs right in your browser.
          </Typography>

          <ToggleButtonGroup
            exclusive
            size="small"
            value={way}
            onChange={(_, v) => v && setWay(v)}
            aria-label="How to load a game"
            sx={{
              mb: 1.5,
              "& .MuiToggleButton-root": {
                textTransform: "none",
                px: 1.75,
                gap: 0.75,
                fontSize: "0.85rem",
              },
            }}
          >
            <ToggleButton value="mine">
              <Icon icon="mdi:account-outline" height={17} />
              My recent games
            </ToggleButton>
            <ToggleButton value="paste">
              <Icon icon="mdi:content-paste" height={16} />
              Paste a game
            </ToggleButton>
          </ToggleButtonGroup>

          <Box sx={{ width: "100%", textAlign: "left" }}>
            {way === "mine" ? (
              <MyGames
                onPick={(game, whiteAtBottom) => open(game, whiteAtBottom)}
              />
            ) : (
              <>
                <PgnDropBox
                  hideHeader
                  onGame={(game, whiteAtBottom) => open(game, whiteAtBottom)}
                />
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1.25, px: 0.5, lineHeight: 1.6 }}
                >
                  <b>Where&apos;s my PGN?</b> On Chess.com open the game, then
                  Share → PGN → Copy. On Lichess open the game, then Share &amp;
                  export → PGN, or just paste the game&apos;s link.
                </Typography>
              </>
            )}
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            No game handy?{" "}
            <Button
              variant="text"
              size="small"
              onClick={openExample}
              sx={{
                p: 0,
                minWidth: 0,
                verticalAlign: "baseline",
                color: "text.primary",
                textDecoration: "underline",
                textUnderlineOffset: 3,
                "&:hover": { bgcolor: "transparent" },
              }}
            >
              Try a famous game
            </Button>
          </Typography>

          <Box
            sx={{
              mt: 4,
              width: { xs: "auto", sm: "100%" },
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
              gap: { xs: 1.5, sm: 2 },
              textAlign: "left",
            }}
          >
            {POINTS.map((p) => (
              <Stack key={p.title} direction="row" spacing={1.25}>
                <Box sx={{ color: "text.secondary", pt: "2px" }}>
                  <Icon icon={p.icon} height={18} />
                </Box>
                <Box>
                  <Typography sx={{ fontWeight: 600, fontSize: "0.9rem" }}>
                    {p.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {p.text}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Box>
        </Stack>

        <Box sx={{ width: "100%", maxWidth: 480, mx: "auto" }}>
          <CoachPreview />
        </Box>
      </Box>

      <Stack
        component="section"
        direction={{ xs: "column", sm: "row" }}
        alignItems="center"
        gap={{ xs: 2, sm: 3 }}
        sx={{
          ...card,
          mt: { xs: 4, md: 7 },
          p: { xs: 2.5, sm: 3 },
          textAlign: { xs: "center", sm: "left" },
        }}
      >
        <CoachAvatar mood="happy" size={84} />
        <Box sx={{ flex: 1 }}>
          <Typography
            component="h2"
            sx={{
              fontSize: { xs: "1.25rem", md: "1.4rem" },
              fontWeight: 650,
              letterSpacing: "-0.02em",
            }}
          >
            Or play a game against the coach
          </Typography>
          <Typography
            color="text.secondary"
            sx={{ mt: 0.5, maxWidth: 560, textWrap: "pretty" }}
          >
            He plays at your level, talks you through each move, and stops you
            before a costly mistake counts.
          </Typography>
        </Box>
        <Button
          component={NextLink}
          href="/play"
          variant="contained"
          size="large"
          sx={{ flexShrink: 0, width: { xs: "100%", sm: "auto" } }}
        >
          Play the coach
        </Button>
      </Stack>

      <Box component="section" sx={{ mt: { xs: 7, md: 9 } }}>
        <Typography
          component="h2"
          sx={{
            fontSize: { xs: "1.35rem", md: "1.6rem" },
            fontWeight: 650,
            letterSpacing: "-0.02em",
            textAlign: "center",
          }}
        >
          After your first review, the coach keeps going
        </Typography>
        <Typography
          color="text.secondary"
          sx={{ mt: 1, mb: 3, textAlign: "center", textWrap: "balance" }}
        >
          Add your username once, and every game you review counts.
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: "repeat(2, 1fr)",
              md: "repeat(4, 1fr)",
            },
            gap: 2,
          }}
        >
          {AFTER.map((a) => (
            <Box
              key={a.href}
              component={NextLink}
              href={a.href}
              sx={{
                ...card,
                p: 2,
                display: "block",
                color: "inherit",
                textDecoration: "none",
                ...LIFT_ON_HOVER,
                "&:hover": { borderColor: "text.secondary" },
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1} mb={0.75}>
                <Icon icon={iconOf(a.href)} height={20} />
                <Typography fontWeight={600}>{a.title}</Typography>
                <Box sx={{ flex: 1 }} />
                <Box sx={{ color: "text.secondary", display: "flex" }}>
                  <Icon icon="mdi:arrow-right" height={16} />
                </Box>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {a.text}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>

      <Stack
        direction={{ xs: "column", sm: "row" }}
        alignItems={{ xs: "flex-start", sm: "center" }}
        gap={2}
        sx={{ ...card, mt: 2, p: 2 }}
      >
        <Box sx={{ display: "flex", color: "text.secondary" }}>
          <Icon icon={SETTINGS_ITEM.icon} height={22} />
        </Box>
        <Box sx={{ flex: 1 }}>
          <Typography fontWeight={600}>
            Want the &quot;why&quot; behind each move?
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Connect a free AI and the coach explains moves in plain words.
            Google&apos;s Gemini takes about two minutes to set up. It&apos;s
            optional: reviews work fully without it.
          </Typography>
        </Box>
        <Button
          component={NextLink}
          href={SETTINGS_ITEM.href}
          variant="outlined"
          sx={{ flexShrink: 0 }}
        >
          Set up the AI coach
        </Button>
      </Stack>
    </Box>
  );
}
