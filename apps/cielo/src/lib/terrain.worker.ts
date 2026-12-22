/// <reference lib="webworker" />
// Renders a full 360° panorama of the real terrain around a point: for every compass direction it
// walks outwards over the elevation grid and records what each line of sight hits first.

export type TerrainRequest = { id: number; lat: number; lon: number; cols: number };
export type Terrain = {
  id: number;
  cols: number;
  rows: number;
  lo: number; // elevation angle of the first row, radians
  hi: number;
  observer: number; // m above sea level
  horizon: Float32Array<ArrayBuffer>; // skyline angle per column
  ridge: Float32Array<ArrayBuffer>; // distance to that skyline, km
  panorama: Uint16Array<ArrayBuffer>; // half floats: distance km, altitude km (-1 = water), normal x, normal z
};

const ROWS = 448;
const LO = (-16 * Math.PI) / 180;
const TILE = 256;
const EARTH = 6371 * 1.15; // km; refraction lets you see slightly past the curve

type Grid = { z: number; x0: number; y0: number; n: number; data: Float32Array; km: number };

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
function half(v: number) {
  f32[0] = v;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  const exp = ((x >>> 23) & 255) - 112;
  if (exp <= 0) return sign;
  if (exp >= 31) return sign | 0x7bff;
  return sign | (exp << 10) | ((x >>> 13) & 1023);
}

const project = (lat: number, lon: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  const n = 2 ** z * TILE;
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};

async function loadGrid(lat: number, lon: number, z: number, n: number): Promise<Grid> {
  const c = project(lat, lon, z);
  const x0 = Math.floor(c.x / TILE) - (n >> 1);
  const y0 = Math.floor(c.y / TILE) - (n >> 1);
  const size = n * TILE;
  const data = new Float32Array(size * size);
  const max = 2 ** z;
  await Promise.all(
    Array.from({ length: n * n }, async (_, i) => {
      const tx = i % n;
      const ty = (i / n) | 0;
      if (y0 + ty < 0 || y0 + ty >= max) return;
      const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${(((x0 + tx) % max) + max) % max}/${y0 + ty}.png`;
      const res = await fetch(url);
      if (!res.ok) return;
      const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      const ctx = new OffscreenCanvas(TILE, TILE).getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0);
      const px = ctx.getImageData(0, 0, TILE, TILE).data;
      for (let y = 0; y < TILE; y++) {
        const row = (ty * TILE + y) * size + tx * TILE;
        for (let x = 0; x < TILE; x++) {
          const k = (y * TILE + x) * 4;
          data[row + x] = px[k] * 256 + px[k + 1] + px[k + 2] / 256 - 32768;
        }
      }
    }),
  );
  return { z, x0: x0 * TILE, y0: y0 * TILE, n: size, data, km: (40075 * Math.cos((lat * Math.PI) / 180)) / (max * TILE) };
}

function sample(g: Grid, px: number, py: number) {
  const x = Math.min(g.n - 1.001, Math.max(0, px));
  const y = Math.min(g.n - 1.001, Math.max(0, py));
  const i = x | 0;
  const j = y | 0;
  const fx = x - i;
  const fy = y - j;
  const k = j * g.n + i;
  const d = g.data;
  return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) + (d[k + g.n] * (1 - fx) + d[k + g.n + 1] * fx) * fy;
}

/** Smooth (cubic B-spline) reading of a coarse grid, free of the facets bilinear filtering leaves up close. */
function smoothSample(g: Grid, px: number, py: number) {
  const i = Math.floor(px);
  const j = Math.floor(py);
  const weights = (f: number) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
  const wx = weights(px - i);
  const wy = weights(py - j);
  let v = 0;
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) v += g.data[(j + b - 1) * g.n + i + a - 1] * wx[a] * wy[b];
  return v;
}

/** Flattens data errors: needles that tower over everything around them, steeper on every side than any real summit. */
function despike(g: Grid, slope: number) {
  const limit = g.km * slope;
  const { data, n } = g;
  const src = data.slice();
  const ring = (i: number, r: number) =>
    (src[i - r] + src[i + r] + src[i - r * n] + src[i + r * n] + src[i - r * n - r] + src[i - r * n + r] + src[i + r * n - r] + src[i + r * n + r]) / 8;
  for (let y = 6; y < n - 6; y++) {
    for (let x = 6; x < n - 6; x++) {
      const i = y * n + x;
      if (src[i] - ring(i, 3) < limit) continue;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) data[i + b * n + a] = Math.min(data[i + b * n + a], ring(i, 5));
    }
  }
}

/**
 * The detailed tiles are broken in places (Iceland sits ~75 m too high and is full of spikes), so they
 * are checked against the coarse ones: isolated spikes are replaced, and a shifted grid is rebuilt.
 */
function repair(near: Grid, far: Grid) {
  const k = 2 ** (near.z - far.z);
  const at = (i: number, o: number, start: number) => (i + o + 0.5) / k - 0.5 - start;
  const diffs: number[] = [];
  for (let y = 4; y < near.n; y += 9) {
    for (let x = 4; x < near.n; x += 9) {
      const h = near.data[y * near.n + x];
      if (h > -2) diffs.push(h - sample(far, at(x, near.x0, far.x0), at(y, near.y0, far.y0)));
    }
  }
  if (!diffs.length) return;
  diffs.sort((a, b) => a - b);
  const shifted = Math.abs(diffs[diffs.length >> 1]) > 40;
  for (let y = 0; y < near.n; y++) {
    for (let x = 0; x < near.n; x++) {
      const i = y * near.n + x;
      const fx = at(x, near.x0, far.x0);
      const fy = at(y, near.y0, far.y0);
      if (shifted || Math.abs(near.data[i] - sample(far, fx, fy)) > 260) near.data[i] = smoothSample(far, fx, fy);
    }
  }
}

self.onmessage = async (e: MessageEvent<TerrainRequest>) => {
  const { id, lat, lon, cols } = e.data;
  try {
    // tile sizes in km shrink with latitude, so pick the zoom that keeps ~80 km of reach
    const zFar = Math.round(Math.log2((40075 * Math.cos((lat * Math.PI) / 180)) / 34));
    const [far, near] = await Promise.all([loadGrid(lat, lon, zFar, 5), loadGrid(lat, lon, zFar + 2, 3)]);
    despike(far, 5000);
    repair(near, far);
    despike(near, 7000); // finer cells resolve real cliffs, so only the absurd goes
    const cf = project(lat, lon, far.z);
    const cn = project(lat, lon, near.z);
    const fx = cf.x - far.x0;
    const fy = cf.y - far.y0;
    const nx = cn.x - near.x0;
    const ny = cn.y - near.y0;
    const reachFar = Math.min(fx, fy, far.n - fx, far.n - fy) * far.km * 0.98;
    const reachNear = Math.min(nx, ny, near.n - nx, near.n - ny) * near.km * 0.96;

    // stand a little above the highest ground nearby, like a balcony or a lookout
    let ground = -1e9;
    for (let a = 0; a < 12; a++) {
      for (const r of [0, 0.15, 0.3]) ground = Math.max(ground, sample(near, nx + (Math.sin(a) * r) / near.km, ny + (Math.cos(a) * r) / near.km));
    }
    const observer = Math.max(0, ground) + 70;

    const horizon = new Float32Array(cols);
    const ridge = new Float32Array(cols);
    const steps: number[] = [];
    for (let d = 0.12; d < reachFar; d += Math.max(0.025, d * 0.0042)) steps.push(d);
    const count = steps.length;
    const heights = new Float32Array(count);
    const angles = new Float32Array(count);

    const walk = (c: number) => {
      const az = (c / cols) * Math.PI * 2;
      const sx = Math.sin(az);
      const sy = -Math.cos(az);
      for (let i = 0; i < count; i++) {
        const d = steps[i];
        const h = d < reachNear ? sample(near, nx + (sx * d) / near.km, ny + (sy * d) / near.km) : sample(far, fx + (sx * d) / far.km, fy + (sy * d) / far.km);
        heights[i] = h;
        // bathymetry is included in the data; anything clearly below sea level is a water surface
        angles[i] = Math.atan2((h < -4 ? 0 : h) - observer - ((d * d) / (2 * EARTH)) * 1000, d * 1000);
      }
    };

    // first pass: how tall is the skyline?
    let top = 0;
    for (let c = 0; c < cols; c++) {
      walk(c);
      let m = -1;
      for (let i = 0; i < count; i++) if (angles[i] > m) [m, ridge[c]] = [angles[i], steps[i]];
      horizon[c] = m;
      if (m > top) top = m;
    }
    const lo = LO;
    const hi = Math.max((4 * Math.PI) / 180, top + 0.005);
    const panorama = new Uint16Array(cols * ROWS * 4);
    const rowOf = (a: number) => ((a - lo) / (hi - lo)) * (ROWS - 1);

    for (let c = 0; c < cols; c++) {
      walk(c);
      const az = (c / cols) * Math.PI * 2;
      const sx = Math.sin(az);
      const sy = -Math.cos(az);
      let filled = -1;
      let best = -2;
      let o = 0;
      const put = (row: number, d: number, i: number) => {
        const h = heights[i];
        const isNear = d < reachNear;
        const g = isNear ? near : far;
        const px = (isNear ? nx : fx) + (sx * d) / g.km;
        const py = (isNear ? ny : fy) + (sy * d) / g.km;
        const span = g.km * 2000;
        const gx = (sample(g, px + 1, py) - sample(g, px - 1, py)) / span;
        const gz = (sample(g, px, py - 1) - sample(g, px, py + 1)) / span;
        const inv = 1 / Math.sqrt(gx * gx + gz * gz + 1);
        o = (row * cols + c) * 4;
        const water = h < -4;
        panorama[o] = half(d);
        panorama[o + 1] = half(water ? -1 : Math.max(0, h) / 1000);
        panorama[o + 2] = half(water ? 0 : -gx * inv);
        panorama[o + 3] = half(water ? 0 : -gz * inv);
      };
      for (let i = 0; i < count; i++) {
        if (angles[i] <= best) continue;
        const from = filled + 1;
        const to = Math.min(ROWS - 1, Math.floor(rowOf(angles[i])));
        const prev = i > 0 ? steps[i - 1] : steps[0];
        for (let r = Math.max(0, from); r <= to; r++) {
          const k = to > filled ? (r - filled) / (to - filled) : 1;
          put(r, prev + (steps[i] - prev) * k, i);
        }
        if (to > filled) filled = to;
        best = angles[i];
      }
      // repeat the skyline upwards so texture filtering never blends the ridge with nothing
      const last = (Math.max(0, filled) * cols + c) * 4;
      for (let r = filled + 1; r < ROWS; r++) panorama.set(panorama.subarray(last, last + 4), (r * cols + c) * 4);
    }

    // sampling outwards in steps leaves a fine staircase on nearby slopes; soften it
    for (let pass = 0; pass < 2; pass++) {
      let before = horizon[cols - 1];
      const firstValue = horizon[0];
      for (let c = 0; c < cols; c++) {
        const here = horizon[c];
        horizon[c] = before * 0.25 + here * 0.5 + (c + 1 < cols ? horizon[c + 1] : firstValue) * 0.25;
        before = here;
      }
    }

    const out: Terrain = { id, cols, rows: ROWS, lo, hi, observer, horizon, ridge, panorama };
    self.postMessage(out, [horizon.buffer, ridge.buffer, panorama.buffer]);
  } catch {
    self.postMessage({ id });
  }
};
