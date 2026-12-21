// "Report a problem": opens a new GitHub issue with a short form and the
// details that help fix a bug. Only the app version, browser, screen size and
// page are filled in: never the game, names, ratings or anything stored on
// the device. Nothing is sent until the person submits the issue themselves.
import { REPO_URL } from "@/branding";

// Set at build time on GitHub (the commit), "dev" when run locally.
export const APP_VERSION = (process.env.NEXT_PUBLIC_COMMIT ?? "dev").slice(
  0,
  7
);

// "Chrome 131 on macOS": no full user-agent string.
export const describeBrowser = (ua: string): string => {
  const browser =
    ua.match(/Edg\/(\d+)/)?.[1] !== undefined
      ? `Edge ${ua.match(/Edg\/(\d+)/)![1]}`
      : ua.match(/Firefox\/(\d+)/)
        ? `Firefox ${ua.match(/Firefox\/(\d+)/)![1]}`
        : ua.match(/CriOS\/(\d+)/)
          ? `Chrome ${ua.match(/CriOS\/(\d+)/)![1]}`
          : ua.match(/Chrome\/(\d+)/)
            ? `Chrome ${ua.match(/Chrome\/(\d+)/)![1]}`
            : ua.match(/Version\/(\d+).*Safari/)
              ? `Safari ${ua.match(/Version\/(\d+).*Safari/)![1]}`
              : "Unknown browser";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "unknown system";
  return `${browser} on ${os}`;
};

export const reportProblemUrl = (page: string): string => {
  const w = typeof window !== "undefined" ? window : undefined;
  const details = [
    `Version: ${APP_VERSION}`,
    `Browser: ${w?.navigator ? describeBrowser(w.navigator.userAgent) : "unknown"}`,
    `Screen: ${w ? `${w.innerWidth}×${w.innerHeight}` : "unknown"}`,
    // The page only: the address after "?" or "#" can hold your game.
    `Page: ${page.split(/[?#]/)[0]}`,
  ].join("\n");
  const body = `**What happened?**


**What did you expect to happen?**


**How can we see it? (steps, or the game's PGN if you're happy to share it)**
1.

<!-- This issue will be public: please don't include personal details. -->
---
${details}`;
  const q = new URLSearchParams({ title: "Problem: ", body });
  return `${REPO_URL}/issues/new?${q.toString()}`;
};
