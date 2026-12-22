// LibRaw runs in its own worker. The bundler does not follow it, so it is served as a plain file.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/raw", { recursive: true });
for (const f of ["worker.js", "libraw.wasm"]) cpSync(`node_modules/libraw-wasm/dist/${f}`, `public/raw/${f}`);
