import { APP_NAME } from "@/branding";
import { PageTitle } from "@/components/pageTitle";
import Board from "@/sections/play/board";
import GameInProgress from "@/sections/play/gameInProgress";
import GameRecap from "@/sections/play/gameRecap";
import GameSettingsButton from "@/sections/play/gameSettings/gameSettingsButton";
import OpponentPicker from "@/sections/play/opponentPicker";
import PlayPanel from "@/sections/play/playPanel";
import {
  gameAtom,
  isGameInProgressAtom,
  opponentAtom,
} from "@/sections/play/states";
import PlayCoach from "@/sections/playCoach";
import { Grid2 as Grid, useMediaQuery, useTheme } from "@mui/material";
import { useAtomValue } from "jotai";

export default function Play() {
  const opponent = useAtomValue(opponentAtom);

  return (
    <Grid
      container
      gap={{ xs: 1.5, md: 4 }}
      justifyContent="space-evenly"
      alignItems="start"
    >
      <PageTitle
        title={`${APP_NAME} · Play`}
        heading={
          opponent === "coach" ? "Play the coach" : "Play against Stockfish"
        }
      />
      {opponent === "coach" ? <PlayCoach /> : <PlayStockfish />}
    </Grid>
  );
}

function PlayStockfish() {
  const isGameInProgress = useAtomValue(isGameInProgressAtom);
  const isPhone = useMediaQuery(useTheme().breakpoints.down("md"));
  const started = useAtomValue(gameAtom).history().length > 0;

  return (
    <>
      {(isGameInProgress || started || !isPhone) && <Board />}
      <PlayPanel>
        {!isGameInProgress && <OpponentPicker />}
        <GameInProgress />
        {!isGameInProgress && <GameSettingsButton />}
        <GameRecap />
      </PlayPanel>
    </>
  );
}
