import {
  Alert,
  Box,
  CssBaseline,
  ThemeProvider,
  useMediaQuery,
} from "@mui/material";
import { storageBlocked } from "@/lib/safeStorage";
import { PropsWithChildren, useEffect, useMemo, useState } from "react";
import Router, { useRouter } from "next/router";
import NavBar from "./NavBar";
import SiteFooter from "@/components/siteFooter";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { buildTheme } from "@/theme";

type ThemeChoice = "system" | "light" | "dark";

export default function Layout({ children }: PropsWithChildren) {
  // A page you move to fades in; the first page shows at once, and the page
  // you're leaving doesn't animate.
  const router = useRouter();
  const [leaving, setLeaving] = useState<string | null>(null);
  useEffect(() => {
    const mark = () => setLeaving(Router.pathname);
    router.events.on("routeChangeStart", mark);
    return () => router.events.off("routeChangeStart", mark);
  }, [router.events]);
  const fadeIn = leaving !== null && leaving !== router.pathname;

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
          <Box
            key={router.pathname}
            sx={fadeIn ? { animation: "occFade 180ms ease-out" } : undefined}
          >
            {children}
          </Box>
        </main>
        <SiteFooter />
      </Box>
    </ThemeProvider>
  );
}
