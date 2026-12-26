import { Icon } from "@iconify/react";
import {
  Box,
  Drawer,
  Link,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { UPSTREAM_NAME, UPSTREAM_URL } from "@/branding";
import { reportProblemUrl } from "@/lib/reportProblem";
import { NAV_ITEMS, SETTINGS_ITEM } from "./navItems";
import { Wordmark } from "./NavBar";

interface Props {
  open: boolean;
  onClose: () => void;
}

// Mobile menu. Play and Database pages still exist but are not linked for now.
export default function NavMenu({ open, onClose }: Props) {
  const router = useRouter();

  return (
    <Drawer anchor="left" open={open} onClose={onClose}>
      <Box
        sx={{
          width: 260,
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box
          sx={{ px: 2.5, height: 56, display: "flex", alignItems: "center" }}
        >
          <Wordmark />
        </Box>
        <List component="nav" aria-label="Main menu" sx={{ px: 1 }}>
          {[...NAV_ITEMS, SETTINGS_ITEM].map(({ text, icon, href }) => (
            <ListItemButton
              key={href}
              component={NextLink}
              href={href}
              onClick={onClose}
              selected={router.pathname === href}
              sx={{ borderRadius: 2, mb: 0.25 }}
            >
              <ListItemIcon sx={{ minWidth: 34, color: "text.secondary" }}>
                <Icon icon={icon} height={19} />
              </ListItemIcon>
              <ListItemText
                primary={text}
                slotProps={{
                  primary: { fontWeight: 550, fontSize: "0.95rem" },
                }}
              />
            </ListItemButton>
          ))}
        </List>
        <Typography
          fontSize="0.8rem"
          color="text.secondary"
          sx={{ px: 2.5, mt: "auto", display: "flex", gap: 2 }}
        >
          <Link
            component={NextLink}
            href="/privacy"
            onClick={onClose}
            color="inherit"
          >
            Privacy
          </Link>
          <Link
            href="#"
            color="inherit"
            onClick={(e) => {
              e.preventDefault();
              onClose();
              window.open(
                reportProblemUrl(router.asPath),
                "_blank",
                "noopener,noreferrer"
              );
            }}
          >
            Report a problem
          </Link>
        </Typography>
        <Typography
          fontSize="0.75rem"
          color="text.secondary"
          sx={{ px: 2.5, py: 2 }}
        >
          Free and open source (AGPL-3.0). Built on{" "}
          <Link
            href={UPSTREAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            color="inherit"
          >
            {UPSTREAM_NAME}
          </Link>{" "}
          by GuillaumeSD.
        </Typography>
      </Box>
    </Drawer>
  );
}
