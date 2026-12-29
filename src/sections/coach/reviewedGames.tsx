import Card from "@/components/card";
import { VISUALLY_HIDDEN } from "@/components/pageTitle";
import {
  clearHistory,
  CoachGameRecord,
  forgetMyNames,
  removeRecord,
} from "@/lib/coachHistory";
import { friendlyDateOf, friendlyDay } from "@/lib/gameDate";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  IconButton,
  Link,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useRouter } from "next/router";

// On phones: opponent, result, accuracy; the rest is tucked under the
// opponent's name.
const WIDE = { display: { xs: "none", sm: "table-cell" } };

const link = (r: CoachGameRecord) => `/?review=${encodeURIComponent(r.id)}`;
const opponentOf = (r: CoachGameRecord) =>
  r.student === "w" ? r.black : r.white;
const playedOn = (r: CoachGameRecord) =>
  friendlyDateOf(r.pgn, r.date) ?? friendlyDay(r.savedAt);

const deleteAll = () => {
  if (
    window.confirm(
      "Delete all your reviewed games and practice puzzles from your coach, with your plan and the names you told me are yours? Your games on the Saved page stay. This can't be undone."
    )
  ) {
    clearHistory();
    forgetMyNames();
  }
};

export default function ReviewedGames({
  records,
}: {
  records: CoachGameRecord[];
}) {
  const router = useRouter();
  const sorted = [...records].sort((a, b) => b.savedAt - a.savedAt);
  return (
    <Card
      title="Reviewed games"
      action={
        <Button color="error" size="small" onClick={deleteAll}>
          Delete all
        </Button>
      }
    >
      <Box sx={{ overflowX: "auto" }}>
        <Table
          size="small"
          sx={{
            "& th, & td": { px: { xs: 1, sm: 2 } },
            "& td": { overflowWrap: { xs: "anywhere", sm: "normal" } },
            "& td.MuiTableCell-paddingCheckbox": {
              pl: { xs: 0, sm: 2 },
              pr: { xs: 0.5, sm: 1.5 },
            },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell sx={WIDE}>Date</TableCell>
              <TableCell>Opponent</TableCell>
              <TableCell sx={WIDE}>Result</TableCell>
              <TableCell align="right">Accuracy</TableCell>
              <TableCell align="right" sx={WIDE}>
                Blunders
              </TableCell>
              <TableCell sx={WIDE}>Opening</TableCell>
              <TableCell>
                <span style={VISUALLY_HIDDEN}>Remove</span>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((r) => (
              <TableRow
                key={r.id}
                hover={!!r.pgn}
                onClick={r.pgn ? () => router.push(link(r)) : undefined}
                sx={{ cursor: r.pgn ? "pointer" : undefined }}
              >
                <TableCell sx={WIDE}>{playedOn(r)}</TableCell>
                <TableCell>
                  {r.pgn ? (
                    <Link
                      component={NextLink}
                      href={link(r)}
                      color="inherit"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {opponentOf(r)}
                    </Link>
                  ) : (
                    opponentOf(r)
                  )}
                  <Typography
                    component="span"
                    fontSize="0.75rem"
                    color="text.secondary"
                  >
                    {" "}
                    (you: {r.student === "w" ? "White" : "Black"})
                  </Typography>
                  <Typography
                    fontSize="0.75rem"
                    color="text.secondary"
                    noWrap
                    sx={{
                      display: { xs: "block", sm: "none" },
                      maxWidth: 140,
                    }}
                  >
                    {r.result === "unknown"
                      ? ""
                      : `${r.result[0].toUpperCase()}${r.result.slice(1)} · `}
                    {playedOn(r)}
                    {r.opening ? ` · ${r.opening}` : ""}
                  </Typography>
                </TableCell>
                <TableCell
                  sx={{
                    textTransform: "capitalize",
                    ...WIDE,
                  }}
                >
                  {r.result === "unknown" ? "?" : r.result}
                </TableCell>
                <TableCell align="right">{r.accuracy.toFixed(1)}%</TableCell>
                <TableCell align="right" sx={WIDE}>
                  {r.blunders}
                </TableCell>
                <TableCell
                  sx={{
                    ...WIDE,
                    maxWidth: 220,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {r.opening ?? "—"}
                </TableCell>
                <TableCell padding="checkbox">
                  <Tooltip title="Remove from coach stats">
                    <IconButton
                      size="small"
                      aria-label="Remove game"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeRecord(r.id);
                      }}
                    >
                      <Icon icon="mdi:delete-outline" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      <Typography fontSize="0.8rem" color="text.secondary" mt={1.5}>
        Only your own games count: ones played under your usernames, or ones you
        add from a review. Everything stays on this device.
      </Typography>
    </Card>
  );
}
