import { useMediaQuery } from "@mui/material";

// True when the device asks for less motion. Read on the first render, so
// use it only in parts drawn in the browser (not in the pre-rendered page).
export const useReducedMotion = () =>
  useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
