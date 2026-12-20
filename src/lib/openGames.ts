// The games you opened recently, kept in this browser only, so the review
// page can live at its own address (/?game=<id>): the browser's Back button
// then works, and refreshing reopens the same game. Games never leave the
// device; the address holds only a short id.
const KEY = "open-games";
const MAX = 15;

export interface OpenGame {
  id: string;
  pgn: string;
  whiteAtBottom: boolean;
  at: number;
}

const read = (): OpenGame[] => {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};

export const saveOpenGame = (g: Omit<OpenGame, "at">) => {
  const rest = read().filter((x) => x.id !== g.id);
  const next = [{ ...g, at: Date.now() }, ...rest].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full: keep only this game
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next.slice(0, 1)));
    } catch {
      /* nothing more to do */
    }
  }
};

export const findOpenGame = (id: string): OpenGame | undefined =>
  read().find((x) => x.id === id);
