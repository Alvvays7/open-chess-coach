// What went wrong getting your games, each with the button that helps.
import { MyGamesState } from "@/hooks/useMyGames";
import { Alert, Button } from "@mui/material";

interface Props {
  my: MyGamesState;
  onFix: () => void; // change the usernames
}

export default function MyGamesProblems({ my, onFix }: Props) {
  return my.problems.map(({ text, fix }) => (
    <Alert
      key={text}
      severity={fix ? "warning" : "info"}
      sx={{ my: 1 }}
      action={
        <Button color="inherit" size="small" onClick={fix ? onFix : my.refresh}>
          {fix ? "Fix it" : "Try again"}
        </Button>
      }
    >
      {text}
    </Alert>
  ));
}
