export const getPaddedNumber = (month: number) => {
  return month < 10 ? `0${month}` : month;
};

export const capitalize = (s: string) => {
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const isInViewport = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();
  return (
    rect.top >= 0 &&
    rect.bottom <= (window.innerHeight || document.documentElement.clientHeight)
  );
};

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const logMessageIfLocalhost = (message: string) => {
  if (!window) return;
  if (window.location.hostname !== "localhost") return;

  console.log(message);
};

// The site answered that this username doesn't exist (as opposed to the site
// being unreachable, which is worth retrying).
export class UserNotFoundError extends Error {}

// Board shortcuts (arrows, "f") must not fire while someone types in a text
// box, or with Cmd/Ctrl/Alt held (Cmd+F is the browser's search).
export const isTypingOrShortcut = (e: KeyboardEvent): boolean => {
  if (e.metaKey || e.ctrlKey || e.altKey) return true;
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return (
    t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)
  );
};
