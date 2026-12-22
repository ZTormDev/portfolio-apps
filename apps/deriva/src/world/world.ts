// The pass: real relief and real road, joined so that a car can drive on it.
import { noise, ridges } from "./noise";

export type Grid = { size: number; cell: number; x: number; z: number; n: number; h: Float32Array };
type Pack = { size: number; cell: number; x: number; z: number };
export type RoadFile = { base: number; near: Pack; mid: Pack; far: Pack; step: number; line: number[] };

/** Undoes the packing of scripts/world.mjs: differences with the neighbours, low bytes first. */
export function unpack(p: Pack, bytes: Uint8Array, base: number): Grid {
  const n = p.size + 1, count = n * n, h = new Float32Array(count), q = new Int32Array(count);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) {
    const d = ((bytes[o] | (bytes[o + count] << 8)) << 16) >> 16, guess = !i ? (j ? q[o - n] : 0) : j ? q[o - 1] + q[o - n] - q[o - n - 1] : q[o - 1];
    q[o] = ((guess + d + 32768) & 65535) - 32768;
    h[o] = q[o] / 4 - base;
  }
  return { ...p, n, h };
}
export function heightAt(g: Grid, x: number, z: number) {
  const u = Math.max(0, Math.min(g.size - 1e-3, (x - g.x) / g.cell)), v = Math.max(0, Math.min(g.size - 1e-3, (z - g.z) / g.cell)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * g.n + i, { h, n } = g;
  return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b;
}

export const STEP = 2;
export type Road = {
  n: number;
  x: Float32Array; y: Float32Array; z: Float32Array;
  /** Unit direction of travel on the map. */
  tx: Float32Array; tz: Float32Array;
  /** Curvature: positive turns right. */
  k: Float32Array;
  /** Half width of the asphalt. */
  w: Float32Array;
  /** Sideways slope: height gained per metre to the right. */
  bank: Float32Array;
  /** Height of the hill 14 m to the right minus 14 m to the left. */
  hill: Float32Array;
  /** What closes the road on the left [0] and on the right [1]. The car stops exactly at what is drawn. */
  sides: [Side, Side];
};
export type Side = {
  /** Metres from the centre to the guard rail or to the foot of the rock. */
  lim: Float32Array;
  /** 0 guard rail, 1 wall of rock, in between while one turns into the other. */
  rock: Float32Array;
  /** Height of the crest of the rock. */
  high: Float32Array;
  /** Width of the verge that has its own mesh, from the edge of the asphalt. */
  reach: Float32Array;
};
const smooth = (v: Float32Array, sigma: number) => {
  const r = Math.ceil(sigma * 2.6), out = new Float32Array(v.length), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma))), sum = k.reduce((a, b) => a + b);
  for (let i = 0; i < v.length; i++) { let s = 0; for (let j = -r; j <= r; j++) s += v[Math.max(0, Math.min(v.length - 1, i + j))] * k[j + r]; out[i] = s / sum; }
  return out;
};

function makeRoad(line: number[], dem: Grid): Road {
  const n = line.length / 3, f = () => new Float32Array(n), r: Road = { n, x: f(), y: f(), z: f(), tx: f(), tz: f(), k: f(), w: f(), bank: f(), hill: f(), sides: [] as unknown as Road["sides"] };
  for (let i = 0; i < n; i++) { r.x[i] = line[i * 3] / 100; r.y[i] = line[i * 3 + 1] / 100; r.z[i] = line[i * 3 + 2] / 100; }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = Math.hypot(dx, dz);
    r.tx[i] = dx / l; r.tz[i] = dz / l;
  }
  for (let i = 1; i < n - 1; i++) r.k[i] = (r.tx[i - 1] * r.tz[i + 1] - r.tz[i - 1] * r.tx[i + 1]) / (2 * STEP);
  r.k = smooth(r.k, 1.6);
  const wide = smooth(r.k.map((k) => Math.min(1, Math.max(0, (Math.abs(k) - 0.016) / 0.03))), 5), lean = smooth(r.k, 6);
  for (let i = 0; i < n; i++) {
    r.w[i] = 4.7 + 2.5 * wide[i];
    r.bank[i] = -Math.max(-0.06, Math.min(0.06, lean[i] * 1.5));
    const rx = -r.tz[i], rz = r.tx[i];
    r.hill[i] = heightAt(dem, r.x[i] + rx * 14, r.z[i] + rz * 14) - heightAt(dem, r.x[i] - rx * 14, r.z[i] - rz * 14);
  }
  r.hill = smooth(r.hill, 5);
  r.sides = [closing(r, -1), closing(r, 1)];
  return r;
}
/** Guard rail towards the drop, rock against the hill, and never an open gap. */
function closing(r: Road, side: 1 | -1): Side {
  const { n } = r, up = r.hill.map((h) => h * side), raw = Float32Array.from(up, (u, i) => (u > (Math.abs(r.k[i]) > 1 / 60 && Math.sign(r.k[i]) !== side ? 2.6 : 1.2) ? 1 : 0));
  // Nothing changes for less than 28 m.
  for (const kind of [0, 1]) for (let i = 0; i < n; ) { let j = i; while (j < n && raw[j] === raw[i]) j++; if (raw[i] === kind && j - i < 14 && i > 0 && j < n) raw.fill(1 - kind, i, j); i = j; }
  const rock = smooth(raw, 2.2), lim = smooth(r.w.map((w, i) => w + 1 + 0.25 * rock[i]), 2), high = smooth(up.map((u, i) => Math.max(1.5, Math.min(4.4, 1.1 + u * 0.3)) * (0.75 + 0.5 * noise(i / 7, side * 31))), 1.5);
  // Inside a hairpin the verge ends before its lines meet at the centre of the turn.
  const tight = r.w.map((w, i) => { let k = 0; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) k = Math.max(k, r.k[j] * side); return Math.max(3.6, Math.min(9.5, k > 1e-3 ? 0.84 / k - w : 9.5)); });
  return { lim, rock, high, reach: smooth(tight, 2).map((v, i) => Math.min(v, tight[i])) };
}
const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
/** Height of the ground `e` metres away from the asphalt, over the plane of the road. */
export function verge(r: Road, i: number, side: 0 | 1, e: number) {
  const q = r.sides[side], L = q.lim[i] - r.w[i], up = side ? r.hill[i] : -r.hill[i], k = q.rock[i], out = e - L;
  const fall = -Math.min(2.4, 0.5 + Math.max(0, -up) * 0.22) * ease((out - 0.35) / 2.8), rise = q.high[i] * (0.82 * ease((out - 0.05) / 0.95) + 0.18 * ease(out / 2.8));
  return -0.1 * ease(e / 0.5) + fall * (1 - k) + rise * k;
}

export type World = {
  base: number;
  near: Grid; mid: Grid; far: Grid;
  road: Road;
  /** Distance to the edge of the asphalt, for every point of the near grid (large when far). */
  edge: Float32Array;
  /** Points of the near grid that stay hidden under the mesh of the verge. */
  under: Uint8Array;
};
export type Place = { i: number; /** Metres along the road. */ s: number; /** Metres to the right of the centre. */ d: number };

/** Where a point is along the road. `hint` is the last known index; without it the whole road is searched. */
export function locate(r: Road, x: number, z: number, hint = -1): Place {
  let best = 0, min = Infinity;
  const from = hint < 0 ? 0 : Math.max(0, hint - 14), to = hint < 0 ? r.n - 1 : Math.min(r.n - 1, hint + 14);
  for (let i = from; i <= to; i++) { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < min) { min = d; best = i; } }
  const along = (x - r.x[best]) * r.tx[best] + (z - r.z[best]) * r.tz[best], t = Math.max(-1, Math.min(1, along / STEP)), j = Math.max(0, Math.min(r.n - 1, best + Math.sign(t))), a = Math.abs(t);
  const cx = r.x[best] + (r.x[j] - r.x[best]) * a, cz = r.z[best] + (r.z[j] - r.z[best]) * a, tx = r.tx[best] + (r.tx[j] - r.tx[best]) * a, tz = r.tz[best] + (r.tz[j] - r.tz[best]) * a;
  return { i: best, s: (best + t) * STEP, d: -(x - cx) * tz + (z - cz) * tx };
}
export const lerpAt = (v: Float32Array, s: number) => { const u = Math.max(0, Math.min(v.length - 1.001, s / STEP)), i = u | 0; return v[i] + (v[i + 1] - v[i]) * (u - i); };
export const surface = (r: Road, p: Place) => lerpAt(r.y, p.s) + lerpAt(r.bank, p.s) * p.d;

const FINE = 4;
export function buildWorld(file: RoadFile, nearRaw: Uint8Array, midRaw: Uint8Array, farRaw: Uint8Array): World {
  const dem = unpack(file.near, nearRaw, file.base), mid = unpack(file.mid, midRaw, file.base), far = unpack(file.far, farRaw, file.base), road = makeRoad(file.line, dem);
  const size = dem.size * FINE, n = size + 1, cell = dem.cell / FINE, h = new Float32Array(n * n), near: Grid = { size, cell, x: dem.x, z: dem.z, n, h };

  // Cubic interpolation of the 10 m relief.
  const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const rows = new Float32Array(dem.n * n), pick = (i: number) => Math.max(0, Math.min(dem.n - 1, i));
  for (let j = 0; j < dem.n; j++) for (let i = 0; i < n; i++) { const u = i / FINE, k = Math.min(dem.n - 2, u | 0), o = j * dem.n; rows[j * n + i] = cubic(dem.h[o + pick(k - 1)], dem.h[o + k], dem.h[o + k + 1], dem.h[o + pick(k + 2)], u - k); }
  for (let j = 0; j < n; j++) { const v = j / FINE, k = Math.min(dem.n - 2, v | 0), t = v - k, a = pick(k - 1) * n, b = k * n, c = (k + 1) * n, d = pick(k + 2) * n; for (let i = 0; i < n; i++) h[j * n + i] = cubic(rows[a + i], rows[b + i], rows[c + i], rows[d + i], t); }

  // How far every point is from the asphalt, and which bit of road is closest.
  const edge = new Float32Array(n * n).fill(99), owner = new Int32Array(n * n).fill(-1), REACH = 36;
  for (let i = 0; i < road.n; i++) {
    const R = Math.ceil((REACH + road.w[i]) / cell), ci = Math.round((road.x[i] - near.x) / cell), cj = Math.round((road.z[i] - near.z) / cell);
    for (let j = Math.max(0, cj - R); j <= Math.min(n - 1, cj + R); j++) for (let k = Math.max(0, ci - R); k <= Math.min(n - 1, ci + R); k++) {
      const d = Math.hypot(near.x + k * cell - road.x[i], near.z + j * cell - road.z[i]) - road.w[i], o = j * n + k;
      if (d < edge[o]) { edge[o] = d; owner[o] = i; }
    }
  }
  // Road bed, cut on the side of the hill and embankment on the other; everything else settles in between.
  const loose: number[] = [], under = new Uint8Array(n * n);
  for (let j = 1; j < n - 1; j++) for (let k = 1; k < n - 1; k++) {
    const o = j * n + k, i = owner[o];
    const x = near.x + k * cell, z = near.z + j * cell, rough = ridges(x / 46 + 3, z / 46) * 9 + ridges(x / 15, z / 15 + 9, 3) * 3 - 5.4;
    if (i < 0) { h[o] += rough; continue; }
    const e = edge[o], d = -(x - road.x[i]) * road.tz[i] + (z - road.z[i]) * road.tx[i], side = d > 0 ? 1 : 0, wide = road.w[i] + 1, y = road.y[i] + road.bank[i] * Math.max(-wide, Math.min(wide, d));
    if (e < Math.min(5.4, road.sides[side].reach[i] - 3.6)) under[o] = 1;
    if (e < 5.4) h[o] = y + (e < 0 ? -0.12 : verge(road, i, side, e) - 0.3 * road.sides[side].rock[i]);
    else if (e < REACH) { loose.push(o); }
    if (e > 10) h[o] += rough * Math.min(1, (e - 10) / 22);
  }
  for (let r = 0; r < 70; r++) for (const o of loose) h[o] += (Math.min(1, 34 / (edge[o] + 8)) * 0.92) * ((h[o - 1] + h[o + 1] + h[o - n] + h[o + n]) / 4 - h[o]);
  for (const o of loose) { const k = o % n, j = (o / n) | 0, a = Math.min(1, (edge[o] - 5) / 9); h[o] += a * (ridges((near.x + k * cell) / 11, (near.z + j * cell) / 11 + 4, 3) - 0.42) * 2.1; }
  return { base: file.base, near, mid, far, road, edge, under };
}
