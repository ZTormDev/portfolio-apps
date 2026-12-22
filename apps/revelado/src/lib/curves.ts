import type { Edit } from "./types";
import { FILMS } from "./films";

/** Monotone cubic through points with increasing x (Fritsch–Carlson). */
export function monotone(xs: number[], ys: number[]) {
  const n = xs.length;
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/** How far a zone can be pushed: a full drag moves it a little over one zone and a half. */
export const ZONE_REACH = 0.17;

/** Contrast, white and black points and the eleven zones, as one curve over the encoded value. */
export function toneCurve(e: Pick<Edit, "rings" | "zones">) {
  const c = e.rings.contrast / 100;
  const w = e.rings.whites / 100;
  const k = e.rings.blacks / 100;
  const xs = Array.from({ length: 11 }, (_, i) => i / 10);
  let last = -1;
  const ys = xs.map((x, i) => {
    const y = Math.max(last + 0.002, Math.max(0, Math.min(1, x + e.zones[i] * ZONE_REACH)));
    last = y;
    return y;
  });
  const zones = monotone(xs, ys);
  return (x: number) => {
    // white and black points move the ends and fade towards the middle
    let v = x + w * 0.16 * Math.pow(x, 2.6) + k * 0.13 * Math.pow(1 - x, 3.2);
    if (k < 0) v = Math.max(0, v);
    // S curve around the middle grey
    const p = 0.46;
    const g = c >= 0 ? 1 + c * 1.15 : 1 / (1 - c * 0.75);
    v = Math.max(0, Math.min(1, v));
    v = v < p ? p * Math.pow(v / p, g) : 1 - (1 - p) * Math.pow((1 - v) / (1 - p), g);
    return zones(v);
  };
}

export const LUT = 512;
export function toneLut(e: Pick<Edit, "rings" | "zones">) {
  const f = toneCurve(e);
  const out = new Float32Array(LUT);
  for (let i = 0; i < LUT; i++) out[i] = f(i / (LUT - 1));
  return out;
}

/** One row per film, one curve per channel. */
export function filmLut() {
  const out = new Float32Array(LUT * FILMS.length * 4);
  const xs = [0, 0.25, 0.5, 0.75, 1];
  FILMS.forEach((film, row) => {
    const f = [film.r, film.g, film.b].map((c) => monotone(xs, c));
    for (let i = 0; i < LUT; i++) for (let k = 0; k < 4; k++) out[(row * LUT + i) * 4 + k] = k < 3 ? f[k](i / (LUT - 1)) : 1;
  });
  return out;
}

const mul = (a: number[], b: number[]) => {
  const o = Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o as number[];
};
const RGB_XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041];
const XYZ_RGB = [3.2404542, -1.5371385, -0.4985314, -0.969266, 1.8760108, 0.041556, 0.0556434, -0.2040259, 1.0572252];
const BRADFORD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];
const BRADFORD_INV = [0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -0.0085287, 0.0400428, 0.9684867];

/** Chromaticity of a daylight or tungsten source of the given colour temperature. */
function planckian(k: number) {
  const x =
    k < 4000
      ? -0.2661239e9 / k ** 3 - 0.2343589e6 / k ** 2 + 0.8776956e3 / k + 0.17991
      : -3.0258469e9 / k ** 3 + 2.1070379e6 / k ** 2 + 0.2226347e3 / k + 0.24039;
  const y =
    k < 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683 : k < 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867 : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}

/** White balance as a chromatic adaptation (Bradford) in linear sRGB, row major. */
export function whiteBalance(temp: number, tint: number) {
  if (!temp && !tint) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const mired = 1e6 / 6504;
  const [x0, y0] = planckian(6504);
  const [x1, y1] = planckian(1e6 / (mired - (temp / 100) * 95));
  // tint moves across the line of temperatures, towards green or magenta
  const y = y1 + (tint / 100) * 0.035;
  const white = (a: number, b: number) => [a / b, 1, (1 - a - b) / b];
  const cone = (w: number[]) => [0, 1, 2].map((r) => BRADFORD[r * 3] * w[0] + BRADFORD[r * 3 + 1] * w[1] + BRADFORD[r * 3 + 2] * w[2]);
  const from = cone(white(x1, y));
  const to = cone(white(x0, y0));
  const d = [to[0] / from[0], 0, 0, 0, to[1] / from[1], 0, 0, 0, to[2] / from[2]];
  return mul(XYZ_RGB, mul(BRADFORD_INV, mul(d, mul(BRADFORD, RGB_XYZ))));
}
