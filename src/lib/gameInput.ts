// Reads what someone pasted to open a game: a PGN, or a game link.
// Shared by the home page box and the "Review another game" pop-up.
import { Chess } from "chess.js";
import { getGameFromPgn } from "@/lib/chess";
import { fetchLichessGame } from "@/lib/lichess";

// A PGN file can hold many games: keep only the first one.
export const firstGame = (text: string): string => {
  const games = text.trim().split(/\n\s*\n(?=\[Event )/);
  return games[0] ?? "";
};

// A pasted game link instead of a PGN. Lichess game ids are 8 letters and
// digits (12 in a player's own link); words like /training are pages.
const LICHESS_PAGES = ["training", "analysis", "tutorial", "practice"];
export const parseLink = (
  text: string
):
  | { site: "lichess"; id: string; whiteAtBottom: boolean }
  | { site: "chesscom" }
  | { site: "other" }
  | undefined => {
  const t = text.trim();
  if (!/^(https?:\/\/)?([\w-]+\.)*\w+\.\w+\/\S*$/i.test(t)) return undefined;
  if (/chess\.com\//i.test(t)) return { site: "chesscom" };
  const m = t.match(
    /lichess\.org\/([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(white|black))?(?:[/?#]|$)/i
  );
  if (m && !LICHESS_PAGES.includes(m[1].toLowerCase()))
    return { site: "lichess", id: m[1], whiteAtBottom: m[2] !== "black" };
  return { site: "other" };
};

export type GameInput =
  | { game: Chess; whiteAtBottom: boolean }
  | { error: string };

export const readGameInput = async (text: string): Promise<GameInput> => {
  const cleaned = firstGame(text);
  if (!cleaned) return { error: "Paste a PGN or upload a .pgn file first." };
  const link = parseLink(cleaned);
  if (link?.site === "chesscom")
    return {
      error:
        "Chess.com game links can't be opened directly. Add your Chess.com username and pick the game from your recent games, or on Chess.com press Share → PGN and paste that here.",
    };
  if (link?.site === "other")
    return {
      error:
        "That's a link, not a game. Paste the game's PGN, or a Lichess game link.",
    };
  if (link?.site === "lichess") {
    const res = await fetchLichessGame(link.id);
    if (typeof res !== "string")
      return {
        error:
          "Couldn't load that game from Lichess. Check the link, or paste the game's PGN instead.",
      };
    try {
      return { game: getGameFromPgn(res), whiteAtBottom: link.whiteAtBottom };
    } catch {
      return {
        error: "Lichess sent a game I couldn't read. Paste its PGN instead.",
      };
    }
  }
  let game: Chess;
  try {
    game = getGameFromPgn(cleaned);
  } catch {
    return {
      error:
        "That doesn't look like a valid PGN. Copy it again from your chess site (usually Share → PGN) and try once more.",
    };
  }
  if (!game.history().length) return { error: "This PGN has no moves in it." };
  return { game, whiteAtBottom: true };
};
