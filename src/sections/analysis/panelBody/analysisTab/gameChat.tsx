import ChatBox from "@/components/chatBox";
import { useChessActions } from "@/hooks/useChessActions";
import {
  buildGameProfile,
  GAME_SUGGESTIONS,
  gameChatSystem,
  gameMoveLinks,
} from "@/lib/coachChat";
import { getGameId } from "@/lib/coachHistory";
import { Icon } from "@iconify/react";
import { Box, ButtonBase, Collapse, Typography } from "@mui/material";
import { useAtomValue } from "jotai";
import { useMemo, useState } from "react";
import { useStudentInfo } from "../../hooks/useStudentSide";
import {
  boardAtom,
  currentPositionAtom,
  gameAtom,
  gameEvalAtom,
} from "../../states";

// "Ask about this game": a chat about the game being reviewed, folded away
// until opened. Moves named in answers jump the board there.
export default function GameChat() {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const position = useAtomValue(currentPositionAtom);
  const { side, watching } = useStudentInfo();
  const { goToMove } = useChessActions(boardAtom);
  const [open, setOpen] = useState(false);
  const plies = game.history().length;
  const ready = !!gameEval && gameEval.positions.length === plies + 1;

  // Built once per game. The facts for the AI are built only when a question
  // is sent, with the move on the board then, so stepping through moves
  // stays fast.
  const moves = useMemo(() => gameMoveLinks(game), [game]);
  const gameId = useMemo(() => (plies ? getGameId(game) : ""), [game, plies]);
  const ply = position.currentMoveIdx;

  if (!ready || !gameEval) return null;

  const system = () =>
    gameChatSystem(
      buildGameProfile({
        game,
        gameEval,
        student: side,
        watching,
        currentPly: ply || undefined,
      })
    );

  return (
    // The panel is a column of fixed height: don't let it squeeze the chat.
    <Box sx={{ flexShrink: 0 }}>
      <ButtonBase
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="game-chat"
        sx={{
          width: "100%",
          justifyContent: "flex-start",
          gap: 1,
          py: 0.5,
          borderRadius: 1,
          color: "text.secondary",
        }}
      >
        <Typography
          variant="overline"
          sx={{ letterSpacing: "0.08em", lineHeight: 1 }}
        >
          Ask about this game
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} height={18} />
      </ButtonBase>
      <Collapse in={open} id="game-chat">
        <Box component="section" aria-label="Ask about this game" pt={1}>
          {/* A new chat for each game: old answers link to its moves. */}
          <ChatBox
            key={gameId}
            title=""
            titleId="game-chat-title"
            system={system}
            moves={moves}
            suggestions={
              watching
                ? GAME_SUGGESTIONS.map((s) =>
                    s.replace("What should I learn", "What can I learn")
                  )
                : GAME_SUGGESTIONS
            }
            noKeyText="Ask anything about this game, like “Where did it turn?” or “Why is this move bad?”, and the coach answers from the engine's review."
            sentWhat="This game's moves and the engine's review"
            onOpenMove={(m) => goToMove(m.ply, game)}
          />
        </Box>
      </Collapse>
    </Box>
  );
}
