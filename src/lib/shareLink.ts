// A link that opens a game in anyone's browser: the game itself travels in
// the address, compressed, after "#" (/#pgn=…). Browsers never send that
// part to any server, so the game reaches only the people you send the link
// to: not GitHub (which hosts the site), and not the apps that fetch a link
// to show a preview of it. Older links used "?pgn=" and still open.
import { Chess } from "chess.js";
import { asset } from "./asset";

// Enough to show the game and its players; clock times and notes are dropped.
const KEEP = [
  "Event",
  "Site",
  "Date",
  "White",
  "Black",
  "Result",
  "WhiteElo",
  "BlackElo",
  "TimeControl",
  "SetUp",
  "FEN",
];

const minimalPgn = (game: Chess): string => {
  const h = game.getHeaders();
  const copy = h.FEN ? new Chess(h.FEN) : new Chess();
  for (const m of game.history()) copy.move(m);
  for (const k of KEEP) if (h[k]) copy.setHeader(k, h[k]);
  return copy.pgn();
};

const toBase64Url = (bytes: Uint8Array) => {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (text: string) => {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

const pipe = async (bytes: Uint8Array, stream: TransformStream) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
    ).arrayBuffer()
  );

const canCompress = () =>
  typeof CompressionStream !== "undefined" &&
  typeof DecompressionStream !== "undefined";

// "z" + compressed, or "r" + plain where the browser can't compress.
export const encodeGame = async (game: Chess): Promise<string> => {
  const bytes = new TextEncoder().encode(minimalPgn(game));
  if (!canCompress()) return "r" + toBase64Url(bytes);
  return (
    "z" + toBase64Url(await pipe(bytes, new CompressionStream("deflate-raw")))
  );
};

export const decodeGame = async (code: string): Promise<string> => {
  const bytes = fromBase64Url(code.slice(1));
  if (code[0] === "r") return new TextDecoder().decode(bytes);
  if (code[0] !== "z" || !canCompress()) throw new Error("bad link");
  return new TextDecoder().decode(
    await pipe(bytes, new DecompressionStream("deflate-raw"))
  );
};

export const buildShareLink = async (
  game: Chess,
  side: "w" | "b"
): Promise<string> => {
  const code = await encodeGame(game);
  const hash = `#pgn=${code}${side === "b" ? "&side=b" : ""}`;
  return `${window.location.origin}${asset("/")}${hash}`;
};
