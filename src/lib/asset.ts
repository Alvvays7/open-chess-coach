// Builds the URL of a file in /public, taking the site's base path into account.
// The base path is empty locally and e.g. "/open-chess-coach" on GitHub Pages,
// set at build time through NEXT_PUBLIC_BASE_PATH (see next.config.ts).
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const asset = (path: string): string =>
  `${BASE_PATH}/${path.replace(/^\/+/, "")}`;
