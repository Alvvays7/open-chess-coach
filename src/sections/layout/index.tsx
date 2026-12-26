import {
  Alert,
  Box,
  CssBaseline,
  ThemeProvider,
  useMediaQuery,
} from "@mui/material";
import { storageBlocked } from "@/lib/safeStorage";
import { PropsWithChildren, useMemo } from "react";
import NavBar from "./NavBar";
import SiteFooter from "@/components/siteFooter";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { buildTheme } from "@/theme";

type ThemeChoice = "system" | "light" | "dark";

export default function Layout({ children }: PropsWithChildren) {
  // Follows the device (light by day, dark at night) until the user picks one.
  const prefersDark = useMediaQuery("(prefers-color-scheme: dark)", {
    noSsr: true,
  });
  const [choice, setChoice] = useLocalStorage<ThemeChoice>(
    "theme-mode",
    "system"
  );
  const mode =
    choice === "light" || choice === "dark"
      ? choice
      : prefersDark
        ? "dark"
        : "light";

  const theme = useMemo(() => buildTheme(mode), [mode]);

  if (choice === null) return null;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}
      >
        <NavBar
          darkMode={mode === "dark"}
          switchDarkMode={() => setChoice(mode === "dark" ? "light" : "dark")}
        />
        <main style={{ flex: 1, padding: "24px clamp(12px, 3vw, 40px) 48px" }}>
          {storageBlocked && (
            <Alert severity="warning" sx={{ mb: 2, maxWidth: 900, mx: "auto" }}>
              This browser blocks this site from saving anything, so your
              reviews and settings will be gone when you close the tab. To keep
              them, allow cookies and site data for this site.
            </Alert>
          )}
          {children}
        </main>
        <SiteFooter />
      </Box>
    </ThemeProvider>
  );
}
