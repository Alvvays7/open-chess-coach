import { TooltipProps } from "recharts";
import { ChartItemData } from "./types";
import { getLineEvalLabel } from "@/lib/chess";

export default function CustomTooltip({
  active,
  payload,
}: TooltipProps<number, number>) {
  if (!active || !payload?.length) return null;

  const data = payload[0].payload as ChartItemData;

  return (
    <div
      style={{
        backgroundColor: "#FFFFFF",
        padding: "4px 8px",
        color: "#18181B",
        fontSize: 13,
        fontWeight: 500,
        border: "1px solid #E7E5DF",
        borderRadius: 6,
      }}
    >
      {getLineEvalLabel(data)}
    </div>
  );
}
