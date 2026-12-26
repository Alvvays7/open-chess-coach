// "Is this your game?" Only games the student includes count on the Coach page.
import {
  addMyName,
  buildRecord,
  findRecord,
  getGameId,
  HISTORY_EVENT,
  includeRecord,
  removeRecord,
} from "@/lib/coachHistory";
import { isCoachGame } from "@/lib/playCoach";
import { Icon } from "@iconify/react";
import { Box, Button, Link, Stack, Typography } from "@mui/material";
import { useAtomValue, useSetAtom } from "jotai";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { boardOrientationAtom, gameAtom, gameEvalAtom } from "../../states";

const playerName = (name: string | undefined, fallback: string) =>
  name && name.trim() && name !== "?" ? name : fallback;

export default function MyGameToggle() {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const [side, setSide] = useState<"w" | "b" | undefined>();
  const setOrientation = useSetAtom(boardOrientationAtom);

  const id = game.history().length ? getGameId(game) : "";

  useEffect(() => {
    if (!id) return;
    const refresh = () => setSide(findRecord(id)?.student);
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, [id]);

  if (!gameEval || !id) return null;

  if (isCoachGame(game))
    return (
      <Typography fontSize="0.85rem" color="text.secondary" px={0.5}>
        A game against your coach. It doesn&apos;t count in your stats.
      </Typography>
    );

  const h = game.getHeaders();
  const white = playerName(h.White, "White");
  const black = playerName(h.Black, "Black");
  // A game you played here against the engine: we know which side was you.
  const youSide =
    (h.White === "You") !== (h.Black === "You")
      ? h.White === "You"
        ? "w"
        : "b"
      : undefined;
  const sides: ("w" | "b")[] = youSide ? [youSide] : ["w", "b"];

  const include = (s: "w" | "b") => {
    includeRecord(buildRecord(game, gameEval, s));
    const name = s === "w" ? h.White : h.Black;
    if (name !== "You") addMyName(name);
    // See the game from your side, like on Chess.com and Lichess.
    setOrientation(s === "w");
  };

  return (
    <Box
      sx={{
        px: 0.5,
        py: 0.25,
      }}
    >
      {side ? (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
          flexWrap="wrap"
        >
          <Typography
            fontSize="0.85rem"
            sx={{ display: "flex", alignItems: "center", gap: 0.75 }}
          >
            <Icon icon="mdi:check-circle" />
            Counted in{" "}
            <Link component={NextLink} href="/coach" color="inherit">
              your coach
            </Link>{" "}
            as{" "}
            {youSide
              ? side === "w"
                ? "White"
                : "Black"
              : side === "w"
                ? white
                : black}
          </Typography>
          <Button
            size="small"
            color="inherit"
            onClick={() => removeRecord(id)}
            sx={{ fontSize: "0.8rem", color: "text.secondary" }}
          >
            Don&apos;t count it
          </Button>
        </Stack>
      ) : (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
          flexWrap="wrap"
        >
          <Typography fontSize="0.85rem" color="text.secondary">
            {youSide
              ? "Add this game to your coach stats?"
              : "Your game? Add it to your coach stats."}
          </Typography>
          <Stack direction="row" gap={0.75} flexWrap="wrap">
            {sides.map((s) => (
              <Button
                key={s}
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => include(s)}
                sx={{ fontSize: "0.8rem", py: 0.3, maxWidth: 200 }}
              >
                <Box
                  component="span"
                  sx={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {youSide ? "Add it" : `I'm ${s === "w" ? white : black}`}
                </Box>
              </Button>
            ))}
          </Stack>
        </Stack>
      )}
    </Box>
  );
}
