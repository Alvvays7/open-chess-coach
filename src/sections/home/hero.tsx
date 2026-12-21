import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { Icon } from "@iconify/react";
import PgnDropBox from "@/sections/loadGame/pgnDropBox";
import MyGames from "@/sections/loadGame/myGames";
import { useLoadPgn } from "@/sections/analysis/hooks/useLoadPgn";
import { getGameFromPgn } from "@/lib/chess";
import { getGameId, markWatched } from "@/lib/coachHistory";
import CoachPreview from "./coachPreview";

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
  // A famous game: you're watching it, not playing it.
  const openExample = () => {
    const g = getGameFromPgn(EXAMPLE_PGN);
    markWatched(getGameId(g));
    loadPgn(g);
  };
  const router = useRouter();
  const missing =
    typeof router.query.missing === "string"
      ? MISSING[router.query.missing]
      : undefined;

  return (
    <Stack
      alignItems="center"
      sx={{ maxWidth: 640, mx: "auto", pt: { xs: 3, md: 8 }, pb: 6 }}
    >
      {missing && (
        <Alert
          severity="info"
          onClose={() => router.replace("/", undefined, { shallow: true })}
          sx={{ mb: 3, width: "100%" }}
        >
          {missing}
        </Alert>
      )}
      <Typography
        component="h1"
        sx={{
          fontSize: { xs: "2rem", md: "2.75rem" },
          fontWeight: 650,
          letterSpacing: "-0.035em",
          lineHeight: 1.1,
          textAlign: "center",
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
          textAlign: "center",
          maxWidth: 520,
          lineHeight: 1.55,
          textWrap: "balance",
        }}
      >
        Pick one of your games or paste one, and a coach walks you through it:
        your accuracy, your biggest mistakes, and what to play instead.
        Stockfish runs right in your browser.
      </Typography>

      <Box sx={{ width: "100%", maxWidth: 600, mb: 4 }}>
        <CoachPreview onTry={openExample} />
      </Box>

      <Stack gap={2} alignItems="center" sx={{ width: "100%", maxWidth: 600 }}>
        <MyGames
          onPick={(game, whiteAtBottom) => loadPgn(game, whiteAtBottom)}
        />
        <PgnDropBox
          hideHeader
          onGame={(game, whiteAtBottom) => loadPgn(game, whiteAtBottom)}
        />
      </Stack>

      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mt: 2, textAlign: "center" }}
      >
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
          mt: 6,
          width: "100%",
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
          gap: { xs: 2, sm: 3 },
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

      <Typography
        variant="body2"
        color="text.secondary"
        sx={{
          mt: 6,
          pt: 3,
          borderTop: 1,
          borderColor: "divider",
          width: "100%",
          textAlign: "center",
          lineHeight: 1.7,
        }}
      >
        <b>Where&apos;s my PGN?</b> On Chess.com open the game, then Share → PGN
        → Copy. On Lichess open the game, then Share &amp; export → PGN.
      </Typography>
    </Stack>
  );
}
