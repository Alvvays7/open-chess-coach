// Which site and speed a rating is from.
import { POOL_LABELS, RatingPool } from "@/lib/ratingScale";
import { MenuItem, TextField } from "@mui/material";

interface Props {
  value: RatingPool;
  onChange: (pool: RatingPool) => void;
}

export default function PoolSelect({ value, onChange }: Props) {
  return (
    <TextField
      select
      label="Rated on"
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value as RatingPool)}
      sx={{ width: 175 }}
    >
      {(Object.keys(POOL_LABELS) as RatingPool[]).map((p) => (
        <MenuItem key={p} value={p}>
          {POOL_LABELS[p]}
        </MenuItem>
      ))}
    </TextField>
  );
}
