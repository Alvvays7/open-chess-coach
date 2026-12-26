import { createTheme, PaletteMode } from "@mui/material";

// "Minimalistically pretty": warm neutrals, one ink accent, thin borders,
// no heavy shadows. Light and dark share the same structure.
const tokens = {
  light: {
    bg: "#FAFAF8",
    paper: "#FFFFFF",
    subtle: "#F3F2EE",
    border: "#E7E5DF",
    text: "#18181B",
    muted: "#6B6A65",
    ink: "#18181B",
    inkText: "#FFFFFF",
  },
  dark: {
    bg: "#121211",
    paper: "#1B1B19",
    subtle: "#232321",
    border: "#2C2C29",
    text: "#EDEDEA",
    muted: "#9C9B95",
    ink: "#EDEDEA",
    inkText: "#121211",
  },
} as const;

export const BOARD_LIGHT = "#EEEED5";
export const BOARD_DARK = "#7C9A5E";

export const buildTheme = (mode: PaletteMode) => {
  const t = tokens[mode];

  return createTheme({
    palette: {
      mode,
      primary: { main: t.ink, contrastText: t.inkText },
      secondary: { main: t.paper, contrastText: t.text },
      error: { main: mode === "light" ? "#C2410C" : "#F28B66" },
      success: { main: mode === "light" ? "#2F7D5B" : "#5FB38A" },
      background: { default: t.bg, paper: t.paper },
      text: { primary: t.text, secondary: t.muted },
      divider: t.border,
      action: {
        hover: t.subtle,
        selected: mode === "light" ? "#ECEAE4" : "#2A2A27",
      },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily:
        '"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      h1: { fontWeight: 650, letterSpacing: "-0.03em" },
      h2: { fontWeight: 650, letterSpacing: "-0.025em" },
      h3: { fontWeight: 650, letterSpacing: "-0.02em" },
      h4: { fontWeight: 600, letterSpacing: "-0.02em" },
      h5: { fontWeight: 600, letterSpacing: "-0.015em" },
      h6: { fontWeight: 600, letterSpacing: "-0.01em" },
      // Card titles.
      subtitle1: { fontWeight: 600, letterSpacing: "-0.01em" },
      button: { textTransform: "none", fontWeight: 550, letterSpacing: 0 },
    },
    components: {
      // Card titles are the page's section headings, so they follow its one
      // h1 as h2s; subtitle2 is used for plain text.
      MuiTypography: {
        defaultProps: {
          variantMapping: { h6: "h2", subtitle1: "h2", subtitle2: "p" },
        },
      },
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
          },
        },
      },
      // A clear ring on whatever the keyboard is on (Tab), never on clicks.
      MuiButtonBase: {
        styleOverrides: {
          root: {
            "&.Mui-focusVisible": {
              outline: `2px solid ${t.ink}`,
              outlineOffset: 2,
            },
          },
        },
      },
      MuiLink: {
        styleOverrides: {
          root: {
            "&:focus-visible": {
              outline: `2px solid ${t.ink}`,
              outlineOffset: 2,
              borderRadius: 2,
            },
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: "none" } },
      },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: "transparent" },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 8, paddingInline: 14 },
          sizeLarge: { paddingBlock: 10, fontSize: "0.95rem" },
          outlined: { borderColor: t.border },
        },
      },
      // iPhone Safari zooms the page in when you tap a field with text under
      // 16px, and leaves it zoomed.
      MuiInputBase: {
        styleOverrides: {
          input: { "@media (pointer: coarse)": { fontSize: 16 } },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: t.paper,
            "& .MuiOutlinedInput-notchedOutline": { borderColor: t.border },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            border: `1px solid ${t.border}`,
            borderRadius: 14,
            boxShadow: "0 24px 48px rgba(0,0,0,0.16)",
          },
        },
      },
      MuiTab: {
        styleOverrides: { root: { textTransform: "none", fontWeight: 550 } },
      },
      MuiTabs: {
        styleOverrides: { indicator: { height: 2, borderRadius: 2 } },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: t.ink,
            color: t.inkText,
            fontSize: "0.75rem",
          },
        },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 500 } },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { borderRadius: 4, backgroundColor: t.subtle },
        },
      },
      // Info boxes in the page's own neutrals, not MUI's blue.
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: 10, alignItems: "center" },
          standardInfo: {
            backgroundColor: t.subtle,
            color: t.text,
            "& .MuiAlert-icon": { color: t.muted },
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: { borderRight: `1px solid ${t.border}` },
        },
      },
    },
  });
};
