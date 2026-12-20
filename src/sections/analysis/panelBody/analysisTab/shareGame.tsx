// "Share this game": makes a picture of the review to post, save or copy.
import { pieceSetAtom } from "@/components/board/states";
import { usePlayersData } from "@/hooks/usePlayersData";
import { buildGameStory } from "@/lib/gameStory";
import { CardCount, drawShareCard, ShareCardData } from "@/lib/shareCard";
import { MoveClassification } from "@/types/enums";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import { atom, useAtom, useAtomValue } from "jotai";
import { useEffect, useMemo, useState } from "react";
import { gameAtom, gameEvalAtom } from "../../states";
import { useStudentSide } from "../../hooks/useStudentSide";
import { buildShareLink } from "@/lib/shareLink";

export const shareOpenAtom = atom(false);

const label = (ply: number, san: string) =>
  `${Math.ceil(ply / 2)}${ply % 2 ? "." : "..."} ${san}`;

const useShareData = (): ShareCardData | undefined => {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const student = useStudentSide();
  const pieceSet = useAtomValue(pieceSetAtom);
  const { white, black } = usePlayersData(gameAtom);

  return useMemo(() => {
    const moves = game.history({ verbose: true });
    if (
      !gameEval ||
      !moves.length ||
      gameEval.positions.length !== moves.length + 1
    )
      return undefined;
    let story;
    try {
      story = buildGameStory(game, gameEval, student);
    } catch {
      return undefined;
    }

    const counts: Record<CardCount, number> = {
      splendid: 0,
      perfect: 0,
      best: 0,
      mistake: 0,
      blunder: 0,
    };
    const mine = moves
      .map((m, i) => ({
        m,
        ply: i + 1,
        cls: gameEval.positions[i + 1]?.moveClassification,
      }))
      .filter((x) => x.m.color === student);
    for (const { cls } of mine) {
      if (cls && cls in counts) counts[cls as CardCount]++;
    }

    const brilliant = mine.find((x) => x.cls === MoveClassification.Splendid);
    const great = mine.find((x) => x.cls === MoveClassification.Perfect);
    const pick = brilliant ?? great;
    const last = moves[moves.length - 1];
    const highlight = pick
      ? {
          fen: pick.m.after,
          from: pick.m.from,
          to: pick.m.to,
          icon: pick.cls as string,
          caption: `${brilliant ? "Brilliant move" : "Great move"}: ${label(pick.ply, pick.m.san)}`,
        }
      : {
          fen: last.after,
          from: last.from,
          to: last.to,
          caption: `Final position after ${label(moves.length, last.san)}`,
        };

    const me = student === "w" ? white : black;
    const opp = student === "w" ? black : white;
    const res = game.getHeaders().Result;
    const won =
      (res === "1-0" && student === "w") || (res === "0-1" && student === "b");
    const lost =
      (res === "1-0" && student === "b") || (res === "0-1" && student === "w");
    const oppName = `${opp.name}${opp.rating ? ` (${opp.rating})` : ""}`;
    const versus = won
      ? `Won against ${oppName}`
      : lost
        ? `Lost to ${oppName}`
        : res === "1/2-1/2"
          ? `Drew with ${oppName}`
          : `${me.name} vs ${oppName}`;

    return {
      title: story.title,
      versus,
      student,
      accuracy:
        student === "w" ? gameEval.accuracy.white : gameEval.accuracy.black,
      opponentAccuracy:
        student === "w" ? gameEval.accuracy.black : gameEval.accuracy.white,
      counts,
      mood: story.mood,
      highlight,
      site: `${window.location.host}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}`,
      pieceSet,
    };
  }, [game, gameEval, student, pieceSet, white, black]);
};

export default function ShareGame() {
  const data = useShareData();
  const game = useAtomValue(gameAtom);
  const student = useStudentSide();
  const [open, setOpen] = useAtom(shareOpenAtom);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open || !data) return undefined;
    let cancelled = false;
    let made: string | null = null;
    setBlob(null);
    setUrl(null);
    setNote("");
    drawShareCard(data)
      .then((b) => {
        if (cancelled) return;
        made = URL.createObjectURL(b);
        setBlob(b);
        setUrl(made);
      })
      .catch(() => !cancelled && setNote("Couldn't make the picture."));
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [open, data]);

  if (!data) return null;

  const file = blob
    ? new File([blob], "chess-review.png", { type: "image/png" })
    : null;
  const canShareFile =
    !!file &&
    typeof navigator !== "undefined" &&
    !!navigator.canShare?.({ files: [file] });
  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window;

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({
        files: [file],
        title: data.title,
        text: `${data.title} ${data.site}`,
      });
    } catch {
      /* cancelled */
    }
  };
  const copyLink = async () => {
    try {
      const link = await buildShareLink(game, student);
      await navigator.clipboard.writeText(link);
      setNote("Link copied! Anyone can open the game with it.");
    } catch {
      setNote("Your browser didn't allow copying the link.");
    }
  };
  const copy = async () => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setNote("Copied! Paste it anywhere.");
    } catch {
      setNote("Your browser didn't allow copying. Use Download instead.");
    }
  };

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        startIcon={<Icon icon="mdi:share-variant" />}
        onClick={() => setOpen(true)}
        sx={{ alignSelf: "flex-start", borderColor: "divider" }}
      >
        Share this game
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ pr: 6 }}>
          Share this game
          <IconButton
            aria-label="Close"
            onClick={() => setOpen(false)}
            sx={{ position: "absolute", right: 12, top: 12 }}
          >
            <Icon icon="mdi:close" />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box
            sx={{
              aspectRatio: "16 / 9",
              borderRadius: "12px",
              overflow: "hidden",
              border: 1,
              borderColor: "divider",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              bgcolor: "action.hover",
            }}
          >
            {url ? (
              <Box
                component="img"
                src={url}
                alt={`${data.title} ${data.versus}. ${data.highlight.caption}`}
                sx={{ width: "100%", display: "block" }}
              />
            ) : (
              <CircularProgress size={28} />
            )}
          </Box>
          <Stack
            direction="row"
            gap={1}
            mt={2}
            flexWrap="wrap"
            alignItems="center"
          >
            {canShareFile && (
              <Button
                variant="contained"
                startIcon={<Icon icon="mdi:share-variant" />}
                onClick={share}
              >
                Share
              </Button>
            )}
            <Button
              component="a"
              variant={canShareFile ? "outlined" : "contained"}
              startIcon={<Icon icon="mdi:download" />}
              disabled={!url}
              href={url ?? undefined}
              download="chess-review.png"
            >
              Download
            </Button>
            <Button
              variant="outlined"
              startIcon={<Icon icon="mdi:link-variant" />}
              onClick={copyLink}
            >
              Copy link
            </Button>
            {canCopy && (
              <Button
                variant="outlined"
                startIcon={<Icon icon="mdi:content-copy" />}
                disabled={!blob}
                onClick={copy}
              >
                Copy image
              </Button>
            )}
            <Typography fontSize="0.85rem" color="text.secondary">
              {note}
            </Typography>
          </Stack>
        </DialogContent>
      </Dialog>
    </>
  );
}
