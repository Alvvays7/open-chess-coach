// What an empty page tells a new user to do. The box to do it (StartHere)
// sits right under the coach's words, so the text points down, not away.
import { ACCOUNTS_EVENT, hasAccounts, loadAccounts } from "@/lib/myAccounts";
import { useEffect, useState } from "react";

export interface GetStarted {
  connected: boolean;
  hint: string; // one sentence, ends with a full stop
}

const build = (connected: boolean): GetStarted =>
  connected
    ? {
        connected,
        hint: "Review your recent games below and I'll fill this in.",
      }
    : {
        connected,
        hint: "Add your Chess.com or Lichess username below and I'll review your recent games in one go.",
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
