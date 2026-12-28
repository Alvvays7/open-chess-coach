// Everything used less often in a review, by name.
import { useChessActions } from "@/hooks/useChessActions";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { getGameToSave } from "@/lib/chess";
import { Icon } from "@iconify/react";
import {
  Button,
  ButtonProps,
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from "@mui/material";
import { useAtomValue, useSetAtom } from "jotai";
import { useRouter } from "next/router";
import { useState } from "react";
import { useKeyMoments } from "./hooks/useKeyMoments";
import { useMyGame } from "./hooks/useMyGame";
import { usePlayFromHere } from "./playFromHere";
import {
  boardAtom,
  evaluationProgressAtom,
  gameAtom,
  gameEvalAtom,
  reviewDialogAtom,
} from "./states";

interface Props {
  // Each is left out while it can't be used.
  analyze?: () => void;
  toStart?: () => void;
  toEnd?: () => void;
  flip: () => void;
  sx: ButtonProps["sx"];
}

export default function MoreMenu({ analyze, toStart, toEnd, flip, sx }: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const router = useRouter();
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const progress = useAtomValue(evaluationProgressAtom);
  const openDialog = useSetAtom(reviewDialogAtom);
  const { addGame, setGameEval, gameFromUrl } = useGameDatabase();
  const { goToMove } = useChessActions(boardAtom);
  const keyMoments = useKeyMoments();
  const mine = useMyGame();
  const { playFromHere } = usePlayFromHere();

  const ply = board.history().length;
  const hasMoves = game.history().length > 0;
  const previousKey = keyMoments.filter((p) => p < ply).at(-1);

  const save = async () => {
    const gameId = await addGame(getGameToSave(game, board));
    if (gameEval) await setGameEval(gameId, gameEval);
    router.replace(
      { query: { gameId }, pathname: router.pathname },
      undefined,
      { shallow: true, scroll: false }
    );
  };

  const item = (
    label: string,
    icon: string,
    onClick: (() => void) | undefined | false,
    note?: string
  ) => (
    <MenuItem
      key={label}
      disabled={!onClick}
      onClick={() => {
        setAnchor(null);
        if (onClick) onClick();
      }}
    >
      <ListItemIcon>
        <Icon icon={icon} height={20} />
      </ListItemIcon>
      <ListItemText primary={label} secondary={note} />
    </MenuItem>
  );

  return (
    <>
      <Button
        variant="outlined"
        color="inherit"
        startIcon={<Icon icon="mdi:dots-horizontal" />}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={sx}
      >
        More
      </Button>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
        transformOrigin={{ vertical: "bottom", horizontal: "right" }}
        slotProps={{ list: { dense: true, "aria-label": "More" } }}
      >
        {item("Play from here", "mdi:chess-knight", playFromHere)}
        <Divider />
        {item("Flip board", "mdi:swap-vertical", flip)}
        {item("Start of the game", "mdi:skip-backward-outline", toStart)}
        {item("End of the game", "mdi:skip-forward-outline", toEnd)}
        {keyMoments.length > 0 &&
          item(
            "Previous key moment",
            "mdi:skip-previous-outline",
            previousKey !== undefined && (() => goToMove(previousKey, game))
          )}
        <Divider />
        {gameFromUrl
          ? item("Saved", "mdi:check", undefined, "Find it on the Saved page")
          : item(
              "Save game",
              "mdi:content-save-outline",
              (hasMoves || ply > 0) && (() => void save())
            )}
        {gameEval &&
          item("Share this game", "mdi:share-variant-outline", () =>
            openDialog("share")
          )}
        {gameEval &&
          item("Game summary", "mdi:text-box-outline", () =>
            openDialog("summary")
          )}
        {item(
          "Copy PGN",
          "mdi:content-copy",
          hasMoves && (() => void navigator.clipboard?.writeText?.(game.pgn()))
        )}
        <Divider />
        {mine?.countedAs &&
          item(
            "Don't count it",
            "mdi:account-remove-outline",
            mine.remove,
            `Counted in your coach as ${mine.countedAs}`
          )}
        {hasMoves &&
          item(gameEval ? "Analyze again" : "Analyze", "mdi:magnify", analyze)}
        {item(
          "Review another game",
          "mdi:plus",
          !progress && (() => openDialog("load"))
        )}
        {item("Engine settings", "mdi:cog-outline", () =>
          openDialog("settings")
        )}
      </Menu>
    </>
  );
}
