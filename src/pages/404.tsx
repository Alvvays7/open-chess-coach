// The page for an address that doesn't exist, in the coach's own words,
// with a way back.
import { APP_NAME } from "@/branding";
import CoachAvatar from "@/components/coachAvatar";
import { PageTitle } from "@/components/pageTitle";
import { Button, Stack, Typography } from "@mui/material";
import NextLink from "next/link";

export default function NotFound() {
  return (
    <Stack
      alignItems="center"
      textAlign="center"
      gap={2}
      sx={{ px: 2, py: { xs: 6, md: 10 }, maxWidth: 520, mx: "auto" }}
    >
      <PageTitle title={`${APP_NAME} · Page not found`} />
      <CoachAvatar mood="thinking" size={88} />
      <Typography variant="h5" component="h1">
        That page isn&apos;t here.
      </Typography>
      <Typography color="text.secondary">
        The address may have a typo, or the page has moved. Everything else is
        one click away.
      </Typography>
      <Stack direction="row" gap={1} flexWrap="wrap" justifyContent="center">
        <Button variant="contained" component={NextLink} href="/">
          Review a game
        </Button>
        <Button variant="outlined" component={NextLink} href="/coach">
          Your coach
        </Button>
      </Stack>
    </Stack>
  );
}
