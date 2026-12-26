import { useMemo } from "react";
import { useScreenSize } from "@/hooks/useScreenSize";

// The board takes the room the panel next to it (or below it) leaves free.
export const usePlayBoardSize = (panelWidth = 300) => {
  const { width, height } = useScreenSize();

  return useMemo(
    () =>
      // 900 is the md layout breakpoint
      window?.innerWidth < 900
        ? Math.min(width, height - 150)
        : Math.min(width - panelWidth, height * 0.83),
    [width, height, panelWidth]
  );
};
