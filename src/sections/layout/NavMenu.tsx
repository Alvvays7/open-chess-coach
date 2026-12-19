import NavLink from "@/components/NavLink";
import { Icon } from "@iconify/react";
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Link,
  Toolbar,
  Typography,
} from "@mui/material";
import { UPSTREAM_NAME, UPSTREAM_URL } from "@/branding";

const MenuOptions = [
  { text: "Play", icon: "streamline:chess-pawn", href: "/play" },
  { text: "Analysis", icon: "streamline:magnifying-glass-solid", href: "/" },
  {
    text: "Database",
    icon: "streamline:database",
    href: "/database",
  },
  { text: "Coach", icon: "mdi:school-outline", href: "/coach" },
  { text: "Roadmap", icon: "mdi:map-marker-path", href: "/roadmap" },
  {
    text: "AI Coach Settings",
    icon: "mdi:robot-outline",
    href: "/ai-settings",
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function NavMenu({ open, onClose }: Props) {
  return (
    <Drawer anchor="left" open={open} onClose={onClose}>
      <Toolbar />
      <Box sx={{ width: 250, overflow: "hidden" }}>
        <List>
          {MenuOptions.map(({ text, icon, href }) => (
            <ListItem key={text} disablePadding sx={{ margin: 0.7 }}>
              <NavLink href={href}>
                <ListItemButton onClick={onClose}>
                  <ListItemIcon style={{ paddingLeft: "0.5em" }}>
                    <Icon icon={icon} height="1.5em" />
                  </ListItemIcon>
                  <ListItemText primary={text} />
                </ListItemButton>
              </NavLink>
            </ListItem>
          ))}
        </List>
        <Typography
          fontSize="0.75rem"
          color="text.secondary"
          sx={{ px: 2.5, py: 2 }}
        >
          Free and open source (AGPL-3.0). Built on{" "}
          <Link href={UPSTREAM_URL} target="_blank" rel="noopener noreferrer">
            {UPSTREAM_NAME}
          </Link>{" "}
          by GuillaumeSD.
        </Typography>
      </Box>
    </Drawer>
  );
}
