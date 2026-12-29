import { Box, Button, IconButton, Tooltip, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import NavMenu from "./NavMenu";
import StreakChip from "@/components/streakChip";
import { NAV_ITEMS, SETTINGS_ITEM } from "./navItems";
import { APP_NAME, REPO_URL } from "@/branding";
import { asset } from "@/lib/asset";

interface Props {
  darkMode: boolean;
  switchDarkMode: () => void;
}

// The row of page links needs this much room; below it, they're in the menu.
const WIDE = "@media (min-width: 1040px)";
// Small phones: the settings button moves out of the bar (it's in the menu).
const SMALL_PHONE = "@media (max-width: 389px)";

export function Wordmark() {
  return (
    <Box
      component={NextLink}
      href="/"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        color: "text.primary",
        textDecoration: "none",
      }}
    >
      <Box
        component="img"
        src={asset("favicon.svg")}
        alt=""
        sx={(theme) => ({
          width: 26,
          height: 26,
          display: "block",
          // The smallest phones: the name matters more than the picture.
          "@media (max-width: 339px)": { display: "none" },
          // The dark tile would vanish into the dark bar: light tile instead.
          filter: theme.palette.mode === "dark" ? "invert(1)" : undefined,
        })}
      />
      <Typography
        component="span"
        sx={{
          fontWeight: 650,
          fontSize: "1rem",
          letterSpacing: "-0.01em",
          whiteSpace: "nowrap",
        }}
      >
        {APP_NAME}
      </Typography>
    </Box>
  );
}

export default function NavBar({ darkMode, switchDarkMode }: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setDrawerOpen(false);
  }, [router.pathname]);

  const isActive = (href: string) =>
    href === "/" ? router.pathname === "/" : router.pathname.startsWith(href);

  return (
    <Box
      component="header"
      sx={{
        position: "sticky",
        top: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        bgcolor: "background.default",
        borderBottom: 1,
        borderColor: "divider",
        backdropFilter: "saturate(180%) blur(8px)",
      }}
    >
      <Box
        sx={{
          height: 56,
          px: "clamp(12px, 3vw, 40px)",
          display: "flex",
          alignItems: "center",
          gap: 1,
          [WIDE]: { gap: 4 },
          [SMALL_PHONE]: { gap: 0.5 },
        }}
      >
        <IconButton
          aria-label="menu"
          onClick={() => setDrawerOpen(true)}
          sx={{ ml: -1, [WIDE]: { display: "none" } }}
        >
          <Icon icon="mdi:menu" height={20} />
        </IconButton>

        <Wordmark />

        <Box
          component="nav"
          sx={{ display: "none", gap: 0.5, [WIDE]: { display: "flex" } }}
        >
          {NAV_ITEMS.map((item) => (
            <Button
              key={item.href}
              component={NextLink}
              href={item.href}
              size="small"
              sx={{
                color: isActive(item.href) ? "text.primary" : "text.secondary",
                bgcolor: isActive(item.href) ? "action.selected" : undefined,
                fontWeight: 550,
                px: 1.5,
                minWidth: 0,
                "&:hover": { bgcolor: "action.hover", color: "text.primary" },
              }}
            >
              {item.text}
            </Button>
          ))}
        </Box>

        <Box
          sx={{ ml: "auto", display: "flex", gap: 0.25, alignItems: "center" }}
        >
          <Box sx={{ mr: 0.75 }}>
            <StreakChip />
          </Box>
          <Tooltip title={SETTINGS_ITEM.text}>
            <IconButton
              component={NextLink}
              href={SETTINGS_ITEM.href}
              aria-label={SETTINGS_ITEM.text}
              sx={{
                color: "text.secondary",
                [SMALL_PHONE]: { display: "none" },
              }}
            >
              <Icon icon={SETTINGS_ITEM.icon} height={19} />
            </IconButton>
          </Tooltip>
          <Tooltip title={darkMode ? "Light mode" : "Dark mode"}>
            <IconButton
              onClick={switchDarkMode}
              aria-label="Toggle dark mode"
              sx={{ color: "text.secondary" }}
            >
              <Icon
                icon={
                  darkMode
                    ? "mdi:white-balance-sunny"
                    : "mdi:moon-waning-crescent"
                }
                height={19}
              />
            </IconButton>
          </Tooltip>
          <Tooltip title="Source code on GitHub">
            <IconButton
              component="a"
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${APP_NAME} source code on GitHub`}
              sx={{
                color: "text.secondary",
                display: { xs: "none", sm: "inline-flex" },
              }}
            >
              <Icon icon="mdi:github" height={19} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <NavMenu open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </Box>
  );
}
