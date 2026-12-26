import { useGetStarted } from "@/hooks/useGetStarted";
import StartHere from "@/sections/loadGame/startHere";
import { APP_NAME } from "@/branding";
import CoachAvatar from "@/components/coachAvatar";
import { PageTitle } from "@/components/pageTitle";
import { HISTORY_EVENT, loadHistory } from "@/lib/coachHistory";
import {
  buildOpeningStats,
  OpeningGroup,
  openingsCoachSays,
} from "@/lib/openingStats";
import { Icon } from "@iconify/react";
import { Box, Button, Link, Stack, Typography } from "@mui/material";
import NextLink from "next/link";
import { useEffect, useState } from "react";

const WIN = "#5B8A3C";
const DRAW = "#8A8A85";
const LOSS = "#C0504D";

const reviewLink = (recordId: string, ply: number) =>
  `/?review=${encodeURIComponent(recordId)}&ply=${ply}`;

function ResultBar({ g }: { g: OpeningGroup }) {
  const parts = [
    { n: g.wins, color: WIN, label: "won" },
    { n: g.draws, color: DRAW, label: "drawn" },
    { n: g.losses, color: LOSS, label: "lost" },
  ].filter((p) => p.n > 0);
  return (
    <Box
      role="img"
      aria-label={`${g.wins} won, ${g.draws} drawn, ${g.losses} lost`}
      sx={{
        display: "flex",
        gap: "2px",
        height: 6,
        borderRadius: "3px",
        overflow: "hidden",
      }}
    >
      {parts.map((p) => (
        <Box key={p.label} sx={{ flex: p.n, bgcolor: p.color }} />
      ))}
    </Box>
  );
}

function OpeningCard({ g }: { g: OpeningGroup }) {
  const slip = g.slip?.error;
  return (
    <Box sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: "12px" }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        gap={1}
      >
        <Typography fontWeight={600}>{g.family}</Typography>
        <Typography
          fontSize="0.85rem"
          color="text.secondary"
          sx={{ whiteSpace: "nowrap" }}
        >
          {g.games} game{g.games === 1 ? "" : "s"}
        </Typography>
      </Stack>
      {g.variations.length > 0 && g.variations[0] !== g.family && (
        <Typography
          fontSize="0.78rem"
          color="text.secondary"
          noWrap
          title={g.variations.join(", ")}
        >
          {g.variations
            .slice(0, 2)
            .map((v) => v.split(":")[1]?.trim() || v)
            .join(" · ")}
          {g.variations.length > 2 && ` +${g.variations.length - 2}`}
        </Typography>
      )}

      <Box sx={{ my: 1.25 }}>
        <ResultBar g={g} />
      </Box>
      <Typography
        fontSize="0.85rem"
        sx={{ fontVariantNumeric: "tabular-nums" }}
      >
        <b>{g.score}%</b> score · {g.wins}W {g.draws}D {g.losses}L ·{" "}
        {g.accuracy.toFixed(0)}% accuracy
      </Typography>
      {g.bookUntil && (
        <Typography fontSize="0.8rem" color="text.secondary">
          Known theory until about move {g.bookUntil}
        </Typography>
      )}

      {slip ? (
        <Box
          sx={{
            mt: 1.25,
            p: 1.25,
            borderRadius: "8px",
            bgcolor: "action.hover",
          }}
        >
          <Typography fontSize="0.85rem">
            {g.slip!.count >= 2 ? "Your usual slip: " : "Your costliest slip: "}
            <b>{slip.error.label}</b>
            {g.slip!.count >= 2 && ` (${g.slip!.count}×)`}
            {slip.error.bestSan && (
              <>
                . Better: <b>{slip.error.bestSan}</b>
              </>
            )}
          </Typography>
          <Stack direction="row" gap={1.5} mt={0.5}>
            <Link
              component={NextLink}
              href={reviewLink(slip.recordId, slip.error.ply)}
              fontSize="0.8rem"
              color="inherit"
            >
              See it in the game
            </Link>
            {g.errors.length > 1 && (
              <Typography fontSize="0.8rem" color="text.secondary">
                {g.errors.length} opening mistakes in all
              </Typography>
            )}
          </Stack>
        </Box>
      ) : (
        g.games >= 1 && (
          <Typography fontSize="0.8rem" color="text.secondary" mt={1}>
            No opening mistakes here. 👍
          </Typography>
        )
      )}
    </Box>
  );
}

export default function OpeningsPage() {
  const getStarted = useGetStarted();
  // Keeps the start box while a review that began there is still going.
  const [started, setStarted] = useState(false);
  const [groups, setGroups] = useState<OpeningGroup[] | null>(null);

  useEffect(() => {
    const load = () => setGroups(buildOpeningStats(loadHistory()));
    load();
    window.addEventListener(HISTORY_EVENT, load);
    return () => window.removeEventListener(HISTORY_EVENT, load);
  }, []);

  if (!groups) return null;
  const says = openingsCoachSays(groups);
  const errorCount = groups.reduce((a, g) => a + g.errors.length, 0);

  const section = (color: "w" | "b") => {
    const list = groups.filter((g) => g.color === color);
    if (!list.length) return null;
    const games = list.reduce((a, g) => a + g.games, 0);
    // A full card is worth it once there's a pattern (2+ games) or a
    // mistake to fix; the rest are listed compactly.
    const cards = list.filter((g) => g.games > 1 || g.errors.length > 0);
    const once = list.filter((g) => !cards.includes(g));
    return (
      <Box sx={{ mb: 4 }}>
        <Typography variant="h6" fontWeight={600} sx={{ mb: 1.5 }}>
          As {color === "w" ? "White" : "Black"}{" "}
          <Typography component="span" color="text.secondary" fontSize="0.9rem">
            {games} game{games === 1 ? "" : "s"}
          </Typography>
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: {
              xs: "1fr",
              sm: "1fr 1fr",
              md: "1fr 1fr 1fr",
            },
          }}
        >
          {cards.map((g) => (
            <OpeningCard key={g.key} g={g} />
          ))}
        </Box>
        {once.length > 0 && (
          <Box sx={{ mt: cards.length ? 2 : 0 }}>
            <Typography
              fontSize="0.85rem"
              color="text.secondary"
              sx={{ mb: 0.75 }}
            >
              Played once, no opening mistakes
            </Typography>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 1,
              }}
            >
              {once.map((g) => (
                <Box
                  key={g.key}
                  sx={{
                    px: 1.25,
                    py: 0.5,
                    border: 1,
                    borderColor: "divider",
                    borderRadius: "8px",
                    fontSize: "0.85rem",
                  }}
                >
                  {g.family}{" "}
                  <Typography
                    component="span"
                    fontSize="0.8rem"
                    color="text.secondary"
                  >
                    · {g.wins ? "won" : g.losses ? "lost" : "drawn"} ·{" "}
                    {Math.round(g.accuracy)}%
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Box sx={{ maxWidth: 1040, mx: "auto", px: 2, pb: 8 }}>
      <PageTitle
        title={`${APP_NAME} · Your openings`}
        heading="Your openings"
      />

      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ mb: 4 }}>
        <CoachAvatar mood={says.mood} size={88} />
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            p: 2,
            borderRadius: "16px",
            borderTopLeftRadius: "4px",
            bgcolor: "action.hover",
            border: 1,
            borderColor: "divider",
          }}
        >
          <Typography fontWeight={600} fontSize="1.05rem" mb={0.5}>
            {says.title}
          </Typography>
          <Typography color="text.secondary" fontSize="0.95rem">
            {groups.length === 0
              ? `I'll show which openings win you games and where you go wrong in them. ${getStarted.hint}`
              : says.lines.join(" ")}
          </Typography>
          <Stack
            direction="row"
            gap={1}
            mt={1.5}
            mb={groups.length === 0 || started ? 0 : undefined}
            flexWrap="wrap"
          >
            {groups.length === 0 ? null : errorCount > 0 ? (
              <Button
                component={NextLink}
                href="/practice?focus=opening"
                variant="contained"
                size="small"
                startIcon={<Icon icon="mdi:target" />}
              >
                Practice opening mistakes ({errorCount})
              </Button>
            ) : null}
          </Stack>
          {(groups.length === 0 || started) && (
            <StartHere onStart={() => setStarted(true)} />
          )}
        </Box>
      </Stack>

      {section("w")}
      {section("b")}
    </Box>
  );
}
