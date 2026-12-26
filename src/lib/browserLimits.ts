// Safari, and every browser on an iPhone or iPad (they all run Safari's
// engine), deletes a site's saved data once the site goes unused for about a
// week. Apps added to the Home Screen are exempt. Everything this app keeps
// is in the browser, so those users need to hear about backups sooner.
export const clearsUnusedData = (
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
  touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
  homeScreen = typeof window !== "undefined" &&
    ((navigator as { standalone?: boolean }).standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches === true)
) => {
  // iPads ask for desktop sites by default and say they're a Mac.
  const apple =
    /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const safari =
    /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(ua);
  return (apple || safari) && !homeScreen;
};

// Ask Safari to keep this site's data. It decides for itself and never asks
// the user. Other browsers are left alone: Firefox would show a prompt.
let asked = false;
export const askToKeepData = () => {
  if (asked || !clearsUnusedData()) return;
  asked = true;
  navigator.storage?.persist?.().catch(() => {});
};
