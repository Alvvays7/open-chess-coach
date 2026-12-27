import ChatBox from "@/components/chatBox";
import { useChessActions } from "@/hooks/useChessActions";
import {
  buildGameProfile,
  GAME_SUGGESTIONS,
  gameChatSystem,
  gameMoveLinks,
} from "@/lib/coachChat";
import { getGameId } from "@/lib/coachHistory";
import { Box } from "@mui/material";
import { useAtomValue } from "jotai";
import { useMemo } from "react";
import { useStudentInfo } from "../../hooks/useStudentSide";
import {
  boardAtom,
  currentPositionAtom,
  gameAtom,
  gameEvalAtom,
} from "../../states";

// "Ask about this game": a chat about the game being reviewed. Moves named in answers jump the board there.
export default function GameChat() {
  const game = useAtomValue(gameAtom);
  const gameEval = useAtomValue(gameEvalAtom);
  const position = useAtomValue(currentPositionAtom);
  const { side, watching } = useStudentInfo();
  const { goToMove } = useChessActions(boardAtom);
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
    <Box component="section" aria-label="Ask about this game">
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
  );
}
