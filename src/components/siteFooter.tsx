// The small links at the bottom of every page.
import { UPSTREAM_NAME, UPSTREAM_URL, REPO_URL } from "@/branding";
import { reportProblemUrl } from "@/lib/reportProblem";
import { Box, Link, Typography } from "@mui/material";
import NextLink from "next/link";
import { useRouter } from "next/router";

export default function SiteFooter() {
  const router = useRouter();
  const link = { color: "inherit", underline: "hover" } as const;

  return (
    <Box
      component="footer"
      sx={{
        px: "clamp(12px, 3vw, 40px)",
        pt: 2,
        pb: { xs: 10, md: 3 }, // phones: clear of the floating settings button
        borderTop: 1,
        borderColor: "divider",
      }}
    >
      <Typography
        fontSize="0.8rem"
        color="text.secondary"
        sx={{ display: "flex", flexWrap: "wrap", gap: "6px 18px" }}
      >
        <Link {...link} component={NextLink} href="/privacy">
          Privacy
        </Link>
        <Link
          {...link}
          // A plain new issue if it's tapped before the page has started
          // up; after that, built on click so it carries the page you're on.
          href={`${REPO_URL}/issues/new`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.preventDefault();
            window.open(
              reportProblemUrl(router.asPath),
              "_blank",
              "noopener,noreferrer"
            );
          }}
        >
          Report a problem
        </Link>
        <Link
          {...link}
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Source code
        </Link>
        <span>
          Free and open source (AGPL-3.0), built on{" "}
          <Link
            {...link}
            href={UPSTREAM_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            {UPSTREAM_NAME}
          </Link>
        </span>
      </Typography>
    </Box>
  );
}
