// Reads what someone pasted to open a game: a PGN, or a game link.
// Shared by the home page box and the "Review another game" pop-up.
import { Chess } from "chess.js";
import { getGameFromPgn, normalizePgn } from "@/lib/chess";
import { isWhiteAtBottom } from "@/lib/coachHistory";
import { fetchLichessGame } from "@/lib/lichess";

// A PGN file can hold many games. A new game starts where a header line
// ([White "…"], [Event "…"], …) follows a blank line; inside one game the
// blank line after the headers is followed by the moves instead.
export const splitGames = (text: string): string[] =>
  text
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n\s*\n(?=\[[A-Za-z]+ ")/)
    .map((g) => g.trim())
    .filter(Boolean);

export const firstGame = (text: string): string => splitGames(text)[0] ?? "";

// "Alice vs Bob · 2026.12.18" for the game picker.
export const describeGame = (pgn: string, n: number): string => {
  const tag = (k: string) => {
    const v = pgn.match(new RegExp(`\\[${k} "([^"]*)"\\]`))?.[1];
    return v && v !== "?" && !v.includes("??") ? v : undefined;
  };
  const players =
    tag("White") || tag("Black")
      ? `${tag("White") ?? "?"} vs ${tag("Black") ?? "?"}`
      : `Game ${n}`;
  const date = tag("Date") ?? tag("UTCDate");
  const result = tag("Result");
  return [players, date, result && result !== "*" ? result : undefined]
    .filter(Boolean)
    .join(" · ");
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

// The PGN's [Variant "…"] header, when it's a variant with other rules
// (Chess960, Crazyhouse, King of the Hill, …). Standard games, and games
// from a set-up position, have none or say so.
export const variantOf = (pgn: string): string | undefined => {
  const v = pgn.match(/^\s*\[Variant\s+"([^"]*)"\s*\]/im)?.[1]?.trim();
  if (!v || /^(standard|from position|fromposition)$/i.test(v)) return;
  return v;
};

const variantError = (v: string) => ({
  error: `This is a ${v} game. ChessAlvvaysOn only reviews standard chess: the engine and the coach don't know ${v} rules, so the review would be wrong.`,
});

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
    const linkVariant = variantOf(res);
    if (linkVariant) return variantError(linkVariant);
    try {
      const game = getGameFromPgn(res);
      return {
        game,
        whiteAtBottom: isWhiteAtBottom(game, link.whiteAtBottom),
      };
    } catch {
      return {
        error: "Lichess sent a game I couldn't read. Paste its PGN instead.",
      };
    }
  }
  const variant = variantOf(cleaned);
  if (variant) return variantError(variant);
  if (isFen(cleaned))
    return {
      error:
        "That's a single position (FEN), not a game. To review a game I need its moves: paste the game's PGN.",
    };
  let game: Chess;
  try {
    game = getGameFromPgn(cleaned);
  } catch {
    const bad = findBadMove(cleaned);
    if (bad)
      return {
        error: `${bad} isn't a legal move in this game, so I can't read past it. The moves before it are fine: check that move, or copy the game again from your chess site.`,
      };
    return {
      error:
        "That doesn't look like a chess game (PGN). If you uploaded a file, check it's the right one; if you pasted, copy it again from your chess site (usually Share → PGN).",
    };
  }
  if (!game.history().length) return { error: "This PGN has no moves in it." };
  return { game, whiteAtBottom: isWhiteAtBottom(game) };
};

// A position (FEN) instead of a game: eight ranks split by slashes.
const isFen = (text: string) =>
  /^\s*([pnbrqkPNBRQK1-8]{1,8}\/){7}[pnbrqkPNBRQK1-8]{1,8}(\s+[wb](\s.*)?)?\s*$/.test(
    text
  );

// Where a PGN stops making sense: the first move that isn't legal, as
// "4. Bxe8" or "4... Bxe8". Nothing when it isn't a game at all.
export const findBadMove = (pgn: string): string | undefined => {
  const text = normalizePgn(pgn);
  const fen = text.match(/\[FEN "([^"]+)"\]/)?.[1];
  let board: Chess;
  try {
    board = new Chess(fen);
  } catch {
    return undefined;
  }
  let body = text
    .split("\n")
    .filter((l) => !/^\s*\[.*\]\s*$/.test(l))
    .join(" ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/;[^\n]*/g, " ");
  // side lines, innermost first
  for (let prev = ""; prev !== body; ) {
    prev = body;
    body = body.replace(/\([^()]*\)/g, " ");
  }
  const tokens = body
    .replace(/\$\d+/g, " ")
    .replace(/\d+\s*\.+/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/[!?]+$/, ""))
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  let played = 0;
  for (const tok of tokens) {
    const n = board.moveNumber();
    const white = board.turn() === "w";
    try {
      board.move(tok, { strict: false });
      played++;
    } catch {
      if (!played) return undefined;
      return white ? `${n}. ${tok}` : `${n}... ${tok}`;
    }
  }
  return undefined;
};
