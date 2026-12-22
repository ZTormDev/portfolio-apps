import type { Road } from "@/world/world";
import { STEP } from "@/world/world";

/** The road seen from above, turned so that it fits a box, as an SVG path. */
export function route(r: Road, from: number, to: number, w: number, h: number, pad: number, lying: boolean) {
  const a = Math.max(0, Math.round(from / STEP)), b = Math.min(r.n - 1, Math.round(to / STEP)), pts: [number, number][] = [];
  for (let i = a; i <= b; i += 2) pts.push([r.x[i], r.z[i]]);
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, mz = pts.reduce((s, p) => s + p[1], 0) / pts.length; let xx = 0, zz = 0, xz = 0;
  for (const [x, z] of pts) { xx += (x - mx) ** 2; zz += (z - mz) ** 2; xz += (x - mx) * (z - mz); }
  let t = 0.5 * Math.atan2(2 * xz, xx - zz); if (!lying) t += Math.PI / 2;
  const turn = (x: number, z: number, k: number) => { const u = x - mx, v = z - mz, c = Math.cos(k), s = Math.sin(k); return [u * c + v * s, -u * s + v * c] as const; };
  // The start goes on the left, or at the top.
  const p0 = turn(...pts[0], t), p1 = turn(...pts[pts.length - 1], t); if (lying ? p0[0] > p1[0] : p0[1] > p1[1]) t += Math.PI;
  const q = pts.map((p) => turn(p[0], p[1], t)), x0 = Math.min(...q.map((p) => p[0])), x1 = Math.max(...q.map((p) => p[0])), y0 = Math.min(...q.map((p) => p[1])), y1 = Math.max(...q.map((p) => p[1])), k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0)), ox = (w - (x1 - x0) * k) / 2, oy = (h - (y1 - y0) * k) / 2;
  const at = (s: number): [number, number] => { const f = Math.max(0, Math.min(r.n - 1.001, s / STEP)), i = Math.floor(f), g = f - i, [u, v] = turn(r.x[i] + (r.x[i + 1] - r.x[i]) * g, r.z[i] + (r.z[i + 1] - r.z[i]) * g, t); return [ox + (u - x0) * k, oy + (v - y0) * k]; };
  const line = (f: number, g: number) => { let d = ""; for (let s = f; s <= g; s += 6) { const [x, y] = at(s); d += `${d ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; } return d; };
  return { at, line };
}
