import type { Crop } from "./types";

export type Size = { w: number; h: number };
/** Row-major 3×3. */
export type M3 = number[];

export const times = (a: M3, b: M3): M3 => {
  const o: M3 = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]);
  return o;
};
export const apply = (m: M3, x: number, y: number): [number, number] => [m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5]];
export const invert = (m: M3): M3 => {
  const [a, b, c, d, e, f] = m;
  const k = 1 / (a * e - b * d);
  return [e * k, -b * k, (b * f - c * e) * k, -d * k, a * k, (c * d - a * f) * k, 0, 0, 1];
};

/** The photo after its quarter turns. */
export const turned = (p: Size, turns: number): Size => (turns % 2 ? { w: p.h, h: p.w } : p);
/** Size in pixels of the cropped photo. */
export function cropped(p: Size, c: Crop): Size {
  const t = turned(p, c.turns);
  return { w: c.w * t.w, h: c.h * t.h };
}

/** From the print (pixels from the centre of the crop, y down) to the photo as shot (0…1). */
export function printToPhoto(p: Size, c: Crop): M3 {
  const t = turned(p, c.turns);
  const a = (c.angle * Math.PI) / 180;
  const s = c.flip ? -1 : 1;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const toTurned: M3 = [(cos * s) / t.w, sin / t.w, c.cx, (-sin * s) / t.h, cos / t.h, c.cy, 0, 0, 1];
  const back: M3 = [
    [1, 0, 0, 0, 1, 0, 0, 0, 1],
    [0, 1, 0, -1, 0, 1, 0, 0, 1],
    [-1, 0, 1, 0, -1, 1, 0, 0, 1],
    [0, -1, 1, 1, 0, 0, 0, 0, 1],
  ][((c.turns % 4) + 4) % 4];
  return times(back, toTurned);
}

const EPS = 1e-6;
const corners = (p: Size, c: Crop) => {
  const t = turned(p, c.turns);
  const a = (c.angle * Math.PI) / 180;
  const w = (c.w * t.w) / 2;
  const h = (c.h * t.h) / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [(Math.cos(a) * x + Math.sin(a) * y) / t.w, (-Math.sin(a) * x + Math.cos(a) * y) / t.h]);
};
export const inside = (p: Size, c: Crop) => corners(p, c).every(([x, y]) => c.cx + x > -EPS && c.cx + x < 1 + EPS && c.cy + y > -EPS && c.cy + y < 1 + EPS);

/** Shrinks the frame about its centre, and slides it, until it only shows photo. */
export function settle(p: Size, c: Crop): Crop {
  const k = corners(p, c);
  const reach = [Math.max(...k.map((q) => Math.abs(q[0]))), Math.max(...k.map((q) => Math.abs(q[1])))];
  const s = Math.min(1, 0.5 / reach[0], 0.5 / reach[1]);
  const rx = reach[0] * s;
  const ry = reach[1] * s;
  return { ...c, w: c.w * s, h: c.h * s, cx: Math.max(rx, Math.min(1 - rx, c.cx)), cy: Math.max(ry, Math.min(1 - ry, c.cy)) };
}
