// Your rating and goal in one quiet line. The boxes show when there's no
// rating yet, or when you ask to change it.
import PoolSelect from "@/components/poolSelect";
import { POOL_LABELS } from "@/lib/ratingScale";
import { Icon } from "@iconify/react";
import { Button, Chip, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { Roadmap } from "./useRoadmap";

export default function RatingBar({ roadmap }: { roadmap: Roadmap }) {
  const { rating, goal } = roadmap;
  const [editing, setEditing] = useState(false);
  const type: typeof rating.type = (...args) => {
    setEditing(true);
    rating.type(...args);
  };

  return (
    <Stack
      direction="row"
      flexWrap="wrap"
      gap={1.25}
      alignItems="center"
      justifyContent="center"
    >
      {rating.known && !editing ? (
        <Button
          color="inherit"
          size="small"
          endIcon={<Icon icon="mdi:pencil-outline" width={16} />}
          onClick={() => setEditing(true)}
        >
          Rated {rating.value} · {POOL_LABELS[rating.pool]}
        </Button>
      ) : (
        <>
          <TextField
            label="Your rating"
            type="number"
            size="small"
            value={rating.value}
            onChange={(e) => type(e.target.value)}
            placeholder="e.g. 800"
            sx={{ width: 130 }}
          />
          <PoolSelect
            value={rating.pool}
            onChange={(p) => type(rating.value, p)}
          />
        </>
      )}
      {goal && (
        <Chip
          icon={<Icon icon="mdi:flag-checkered" />}
          label={goal.label}
          variant="outlined"
          size="small"
        />
      )}
      {rating.note && (
        <Typography
          fontSize="0.8rem"
          color="text.secondary"
          textAlign="center"
          width="100%"
        >
          {rating.note}
        </Typography>
      )}
    </Stack>
  );
}
