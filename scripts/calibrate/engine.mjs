// The app's own engine (Stockfish 18 Lite), run in Node.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const PATH = fileURLToPath(
  new URL("../../public/engines/stockfish-18/stockfish-18-lite-single.js", import.meta.url)
);

export const startEngine = async () => {
  const child = spawn(process.execPath, [PATH], { stdio: ["pipe", "pipe", "ignore"] });
  let lines = [];
  let waiting = null;
  let rest = "";
  child.stdout.on("data", (chunk) => {
    const parts = (rest + chunk).split("\n");
    rest = parts.pop();
    for (const line of parts) {
      lines.push(line.trim());
      if (waiting && line.startsWith(waiting.end)) {
        const { resolve } = waiting;
        waiting = null;
        resolve(lines);
      }
    }
  });
  const run = (commands, end) =>
    new Promise((resolve) => {
      lines = [];
      waiting = { end, resolve };
      child.stdin.write(commands.join("\n") + "\n");
    });
  await run(["uci"], "uciok");
  return { run, quit: () => child.kill() };
};
