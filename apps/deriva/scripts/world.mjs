// Builds the data of the pass: the real road from OpenStreetMap and the real relief from AWS Terrain Tiles.
// usage: node scripts/world.mjs   (keeps the downloads in .cache so it can run again without the network)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import sharp from "sharp";

const LAT = -32.8535, LON = -70.143, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KZ = 110900, BASE = 2300;
const CACHE = new URL("../.cache/", import.meta.url), OUT = new URL("../public/world/", import.meta.url);
for (const d of [CACHE, OUT]) mkdirSync(d, { recursive: true });
const AGENT = { "User-Agent": "portfolio-track-builder/1.0" };

/* ---- Road ---- */
const WAYS = [26489535, 26489534, 1131055872, 1131055873, 26489533, 1131055875, 1131055874, 26489532, 862217106, 862217107, 207562350];
async function road() {
  const file = new URL("road.json", CACHE);
  if (!existsSync(file)) {
    const q = `[out:json][timeout:50];way(id:${WAYS.join()});out tags geom;`;
    const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: AGENT, body: new URLSearchParams({ data: q }) });
    if (!r.ok) throw new Error(`Overpass ${r.status}`);
    writeFileSync(file, await r.text());
  }
  const ways = JSON.parse(readFileSync(file, "utf8")).elements.filter((w) => WAYS.includes(w.id)).map((w) => w.geometry.map((p) => [(p.lon - LON) * KX, -(p.lat - LAT) * KZ]));
  // Joins the pieces from the top of the pass downwards.
  const top = [(-70.1309 - LON) * KX, -(-32.8442 - LAT) * KZ], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let line = [], end = top;
  while (ways.length) {
    let best = 0, turn = false, d = Infinity;
    ways.forEach((w, i) => { for (const [p, t] of [[w[0], false], [w[w.length - 1], true]]) if (far(p, end) < d) { d = far(p, end); best = i; turn = t; } });
    const [w] = ways.splice(best, 1);
    if (turn) w.reverse();
    if (d > 60) throw new Error(`gap of ${Math.round(d)} m`);
    line = line.concat(line.length ? w.slice(1) : w);
    end = line[line.length - 1];
  }
  return line;
}
/** Points every `step` metres. */
function even(line, step) {
  const out = [line[0].slice()];
  let left = step;
  for (let i = 1; i < line.length; i++) {
    let [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    let d = Math.hypot(bx - ax, bz - az);
    while (d >= left) { const t = left / d; ax += (bx - ax) * t; az += (bz - az) * t; out.push([ax, az]); d -= left; left = step; }
    left -= d;
  }
  return out;
}
const smooth = (v, sigma) => {
  const r = Math.ceil(sigma * 3), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  return v.map((_, i) => { let s = 0, w = 0; for (let j = -r; j <= r; j++) { const n = Math.max(0, Math.min(v.length - 1, i + j)); s += v[n] * k[j + r]; w += k[j + r]; } return s / w; });
};

/* ---- Relief ---- */
async function relief(z, x0, x1, y0, y1) {
  const W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256, out = new Float32Array(W * H), jobs = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push([x, y]);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let j; (j = jobs.pop()); ) {
      const [x, y] = j, file = new URL(`${z}-${x}-${y}.png`, CACHE);
      if (!existsSync(file)) {
        const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, { headers: AGENT });
        if (!r.ok) throw new Error(`tile ${r.status}`);
        writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      const { data, info } = await sharp(readFileSync(file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let b = 0; b < 256; b++) for (let a = 0; a < 256; a++) { const o = (b * 256 + a) * info.channels; out[((y - y0) * 256 + b) * W + (x - x0) * 256 + a] = data[o] * 256 + data[o + 1] + data[o + 2] / 256 - 32768; }
    }
  }));
  return { at(lat, lon) {
    const n = 2 ** z, u = (((lon + 180) / 360) * n - x0) * 256 - 0.5, v = (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - y0) * 256 - 0.5;
    const i = Math.max(0, Math.min(W - 2, Math.floor(u))), j = Math.max(0, Math.min(H - 2, Math.floor(v))), fx = Math.max(0, Math.min(1, u - i)), fy = Math.max(0, Math.min(1, v - j)), o = j * W + i;
    return (out[o] * (1 - fx) + out[o + 1] * fx) * (1 - fy) + (out[o + W] * (1 - fx) + out[o + W + 1] * fx) * fy;
  } };
}
const tile = (lat, lon, z) => { const n = 2 ** z; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)]; };
/** Square grid of heights centred on (cx, cz), stored as differences so it packs well. */
async function grid(name, z, size, cell, cx, cz, blur) {
  const half = (size * cell) / 2, geo = (x, zz) => [LAT - zz / KZ, LON + x / KX];
  const [a, b] = [geo(cx - half, cz - half), geo(cx + half, cz + half)], [x0, y0] = tile(a[0], a[1], z), [x1, y1] = tile(b[0], b[1], z);
  const r = await relief(z, x0, x1, y0, y1), n = size + 1;
  let h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = r.at(...geo(cx - half + i * cell, cz - half + j * cell));
  for (let p = 0; p < blur; p++) {
    const s = h.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const o = j * n + i; s[o] = h[o] * 0.36 + (h[o - 1] + h[o + 1] + h[o - n] + h[o + n]) * 0.12 + (h[o - n - 1] + h[o - n + 1] + h[o + n - 1] + h[o + n + 1]) * 0.04; }
    h = s;
  }
  const q = new Int32Array(n * n).map((_, i) => Math.round(h[i] * 4)), d = Buffer.alloc(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, guess = !i ? (j ? q[o - n] : 0) : j ? q[o - 1] + q[o - n] - q[o - n - 1] : q[o - 1]; d.writeInt16LE(((q[o] - guess + 32768) & 65535) - 32768, o * 2); }
  // Low bytes first, then high bytes: gzip likes it better.
  const split = Buffer.concat([d.filter((_, i) => i % 2 === 0), d.filter((_, i) => i % 2 === 1)]), z1 = gzipSync(split, { level: 9 });
  writeFileSync(new URL(`${name}.bin`, OUT), z1);
  console.log(name, n, "x", n, `${z1.length >> 10} KB`, "from", Math.min(...h.filter((_, i) => i % 97 === 0)).toFixed(0), "to", Math.max(...h.filter((_, i) => i % 97 === 0)).toFixed(0));
  return { size, cell, x: cx - half, z: cz - half, at: (x, zz) => { const u = (x - cx + half) / cell, v = (zz - cz + half) / cell, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, o = j * n + i; return (h[o] * (1 - fx) + h[o + 1] * fx) * (1 - fz) + (h[o + n] * (1 - fx) + h[o + n + 1] * fx) * fz; } };
}

const raw = even(await road(), 1), xs = smooth(raw.map((p) => p[0]), 4.5), zs = smooth(raw.map((p) => p[1]), 4.5);
const near = await grid("near", 14, 256, 10, 180, 0, 3), mid = await grid("mid", 13, 256, 40, 180, 0, 1), far = await grid("far", 10, 384, 240, 180, 0, 0);
const line = even(xs.map((x, i) => [x, zs[i]]), 2).slice(0, 4165);
// The road goes down all the way, never steeper than 9 %.
let ys = smooth(line.map(([x, z]) => near.at(x, z)), 28);
for (let r = 0; r < 500; r++) {
  for (let i = 1; i < ys.length; i++) { const d = ys[i - 1] - ys[i], w = Math.max(0.03, Math.min(0.17, d)); const e = (d - w) / 2; ys[i - 1] -= e; ys[i] += e; }
}
ys = smooth(ys, 10);
const grade = ys.slice(1).map((y, i) => (ys[i] - y) / 2);
console.log("road", line.length * 2, "m, from", ys[0].toFixed(0), "to", ys[ys.length - 1].toFixed(0), "m, steepest", (Math.max(...grade) * 100).toFixed(1), "%");
const pack = ({ size, cell, x, z }) => ({ size, cell, x, z });
writeFileSync(new URL("road.json", OUT), JSON.stringify({ base: BASE, near: pack(near), mid: pack(mid), far: pack(far), step: 2, line: line.flatMap(([x, z], i) => [Math.round(x * 100), Math.round(ys[i] * 100 - BASE * 100), Math.round(z * 100)]) }));
