// MapLibre resolves its worker relative to its own module URL, which a bundler rewrites.
// Serving the worker from /public keeps it on a stable, same-origin address.
import { copyFileSync } from "node:fs";

copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre-gl-worker.mjs");
