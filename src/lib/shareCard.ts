// Draws a shareable picture of a reviewed game on a canvas: the highlight
// position on a small board, the coach's face, your accuracy and your best
// moment. No server: it all happens in the browser.
import { Chess } from "chess.js";
import { asset } from "@/lib/asset";
import { BOARD_DARK, BOARD_LIGHT } from "@/theme";

export type CardCount = "splendid" | "perfect" | "best" | "mistake" | "blunder";

export interface ShareCardData {
  title: string; // "Great game!"
  versus: string; // "Won against Bob (1520)"
  student: "w" | "b";
  accuracy: number;
  opponentAccuracy: number;
  // Your side isn't known: show both players' accuracy (accuracy = White's,
  // opponentAccuracy = Black's) and no move counts.
  players?: { white: string; black: string };
  counts?: Record<CardCount, number>;
  mood: string; // coach face
  highlight: {
    fen: string; // position after the move
    from?: string;
    to?: string;
    icon?: string; // icons/<name>.png
    caption: string; // "Brilliant move: 16. Qb8+"
  };
  site: string; // "alvvays7.github.io/open-chess-coach"
  pieceSet: string;
}

const W = 1200;
const H = 675;
const SCALE = 2;
const PAD = 48;
const INK = "#1B1B1A";
const MUTED = "#6B6B66";
const BG = "#F7F6F2";

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const font = (weight: number, size: number) => {
  const family =
    typeof document !== "undefined"
      ? getComputedStyle(document.body).fontFamily
      : "sans-serif";
  return `${weight} ${size}px ${family}`;
};

// Wraps text into at most maxLines lines; returns the y after the last line.
const wrap = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
) => {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      if (lines === maxLines - 1) {
        let cut = line;
        while (ctx.measureText(`${cut}…`).width > maxWidth)
          cut = cut.slice(0, -1);
        ctx.fillText(`${cut}…`, x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      y += lineHeight;
      lines++;
      line = words[i];
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y);
  return y + lineHeight;
};

const squareXY = (sq: string, flip: boolean, size: number) => {
  const file = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]) - 1;
  const col = flip ? 7 - file : file;
  const row = flip ? rank : 7 - rank;
  return { x: col * size, y: row * size };
};

async function drawBoard(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  x0: number,
  y0: number,
  size: number
) {
  const sq = size / 8;
  const flip = data.student === "b";
  const board = new Chess(data.highlight.fen).board();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, 10);
  ctx.clip();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? BOARD_LIGHT : BOARD_DARK;
      ctx.fillRect(x0 + c * sq, y0 + r * sq, sq, sq);
    }
  }
  for (const s of [data.highlight.from, data.highlight.to]) {
    if (!s) continue;
    const { x, y } = squareXY(s, flip, sq);
    ctx.fillStyle = "rgba(255, 214, 51, 0.55)";
    ctx.fillRect(x0 + x, y0 + y, sq, sq);
  }
  ctx.restore();

  const pieces = board.flat().filter(Boolean) as {
    square: string;
    type: string;
    color: string;
  }[];
  const images = await Promise.all(
    pieces.map((p) =>
      loadImage(
        asset(`piece/${data.pieceSet}/${p.color}${p.type.toUpperCase()}.svg`)
      )
    )
  );
  pieces.forEach((p, i) => {
    const img = images[i];
    if (!img) return;
    const { x, y } = squareXY(p.square, flip, sq);
    ctx.drawImage(img, x0 + x, y0 + y, sq, sq);
  });

  // Move label icon on the destination square, like the review board.
  if (data.highlight.to && data.highlight.icon) {
    const icon = await loadImage(asset(`icons/${data.highlight.icon}.png`));
    if (icon) {
      const { x, y } = squareXY(data.highlight.to, flip, sq);
      const s = sq * 0.42;
      ctx.drawImage(icon, x0 + x + sq - s * 0.75, y0 + y - s * 0.25, s, s);
    }
  }
}

export async function drawShareCard(data: ShareCardData): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  if (document.fonts?.ready) await document.fonts.ready;

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const boardSize = H - PAD * 2;
  await drawBoard(ctx, data, PAD, PAD, boardSize);

  const x = PAD + boardSize + 48;
  const colW = W - x - PAD;
  ctx.textBaseline = "alphabetic";

  // Header: coach face + name.
  const face = await loadImage(asset(`coach/${data.mood}.jpg`));
  const fs = 72;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + fs / 2, PAD + fs / 2, fs / 2, 0, Math.PI * 2);
  ctx.fillStyle = "#E9E7E0";
  ctx.fill();
  ctx.clip();
  if (face) ctx.drawImage(face, x, PAD, fs, fs);
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = font(650, 22);
  ctx.fillText("Open Chess Coach", x + fs + 16, PAD + 32);
  ctx.fillStyle = MUTED;
  ctx.font = font(450, 17);
  ctx.fillText("Free game review", x + fs + 16, PAD + 56);

  // Title and opponent.
  let y = PAD + fs + 64;
  ctx.fillStyle = INK;
  ctx.font = font(700, 44);
  y = wrap(ctx, data.title, x, y, colW, 50, 2);
  ctx.fillStyle = MUTED;
  ctx.font = font(450, 21);
  y = wrap(ctx, data.versus, x, y - 8, colW, 28, 1);

  // Accuracy.
  y += 34;
  if (data.players) {
    // Both players, side by side.
    const half = colW / 2;
    const cols = [
      { name: data.players.white, side: "WHITE", acc: data.accuracy },
      { name: data.players.black, side: "BLACK", acc: data.opponentAccuracy },
    ];
    cols.forEach((c, i) => {
      const cx0 = x + i * half;
      ctx.fillStyle = MUTED;
      ctx.font = font(500, 17);
      wrap(
        ctx,
        `${c.side} · ${c.name.toUpperCase()}`,
        cx0,
        y,
        half - 16,
        22,
        1
      );
      ctx.fillStyle = INK;
      ctx.font = font(750, 56);
      ctx.fillText(`${c.acc.toFixed(1)}%`, cx0, y + 60);
    });
    y += 112;
  } else {
    ctx.fillStyle = MUTED;
    ctx.font = font(500, 17);
    ctx.fillText("YOUR ACCURACY", x, y);
    ctx.fillStyle = INK;
    ctx.font = font(750, 76);
    const acc = `${data.accuracy.toFixed(1)}%`;
    ctx.fillText(acc, x, y + 72);
    const accW = ctx.measureText(acc).width;
    ctx.fillStyle = MUTED;
    ctx.font = font(450, 19);
    ctx.fillText(
      `Opponent ${data.opponentAccuracy.toFixed(1)}%`,
      x + accW + 20,
      y + 70
    );
    y += 124;
  }

  // Highlight.
  const hlIcon = data.highlight.icon
    ? await loadImage(asset(`icons/${data.highlight.icon}.png`))
    : null;
  let hx = x;
  if (hlIcon) {
    ctx.drawImage(hlIcon, x, y - 24, 30, 30);
    hx += 40;
  }
  ctx.fillStyle = INK;
  ctx.font = font(600, 23);
  wrap(ctx, data.highlight.caption, hx, y, colW - (hx - x), 28, 1);
  y += 48;

  // Move counts.
  const order: CardCount[] = [
    "splendid",
    "perfect",
    "best",
    "mistake",
    "blunder",
  ];
  const icons = await Promise.all(
    order.map((k) => loadImage(asset(`icons/${k}.png`)))
  );
  let cx = x;
  ctx.font = font(600, 20);
  const counts = data.counts;
  if (counts)
    order.forEach((k, i) => {
      const img = icons[i];
      if (img) ctx.drawImage(img, cx, y - 20, 24, 24);
      ctx.fillStyle = INK;
      const n = String(counts[k]);
      ctx.fillText(n, cx + 30, y);
      cx += 30 + ctx.measureText(n).width + 22;
    });

  // Footer.
  ctx.fillStyle = MUTED;
  ctx.font = font(450, 17);
  ctx.fillText(data.site, x, H - PAD);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No image"))),
      "image/png"
    )
  );
}
