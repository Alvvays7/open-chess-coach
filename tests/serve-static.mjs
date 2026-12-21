// Serves the built site (out/) the way GitHub Pages does: /coach finds
// coach.html, and unknown pages get 404.html with a 404 status.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("out");
const PORT = Number(process.env.PORT ?? 4173);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};

const find = (p) => {
  for (const c of [p, `${p}.html`, path.join(p, "index.html")]) {
    if (c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile())
      return c;
  }
};

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = find(path.join(ROOT, url));
    const status = file ? 200 : 404;
    const body = file ?? path.join(ROOT, "404.html");
    res.writeHead(status, {
      "Content-Type": TYPES[path.extname(body)] ?? "application/octet-stream",
    });
    fs.createReadStream(body).pipe(res);
  })
  .listen(PORT, () => console.log(`serving out/ on http://localhost:${PORT}`));
