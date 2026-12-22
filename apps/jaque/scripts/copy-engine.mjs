// Stockfish runs as a plain worker file, so it is served from public/ instead of being bundled.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/engine", { recursive: true });
for (const f of ["bin/stockfish-19-lite-single.js", "bin/stockfish-19-lite-single.wasm", "Copying.txt"]) {
  copyFileSync(`node_modules/stockfish/${f}`, `public/engine/${f.replace("bin/", "")}`);
}
