// What an empty page tells a new user to do: add their username, or, once
// it's added, review their recent games in one go from the Review page.
import { ACCOUNTS_EVENT, hasAccounts, loadAccounts } from "@/lib/myAccounts";
import { useEffect, useState } from "react";

export interface GetStarted {
  connected: boolean;
  hint: string; // one sentence, ends with a full stop
  cta: string; // button label
  href: string; // the Review page's username / recent games section
}

const build = (connected: boolean): GetStarted =>
  connected
    ? {
        connected,
        hint: 'Press "Review 10 games" on the Review page and I\'ll go through your recent games for you.',
        cta: "Review my recent games",
        href: "/#my-games",
      }
    : {
        connected,
        hint: "Add your Chess.com or Lichess username on the Review page, then I can review your recent games in one go.",
        cta: "Add my username",
        href: "/#my-games",
      };

export const useGetStarted = (): GetStarted => {
  // Same text on the server and the first render; localStorage is read after.
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const refresh = () => setConnected(hasAccounts(loadAccounts()));
    refresh();
    window.addEventListener(ACCOUNTS_EVENT, refresh);
    return () => window.removeEventListener(ACCOUNTS_EVENT, refresh);
  }, []);
  return build(connected);
};
