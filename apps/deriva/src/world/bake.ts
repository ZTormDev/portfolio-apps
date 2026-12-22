// Light that does not move: slope, shadows of the mountains and hollows, one texel per point of the relief.
import { type Grid, heightAt } from "./world";

export type Sun = readonly [number, number, number];
/** Height under which each point is in shadow, sweeping the grid away from the sun. */
export function shadowLine(g: Grid, sun: Sun, outside: ((x: number, z: number) => number) | null) {
  const { n, h, cell } = g, s = new Float32Array(n * n), flat = Math.hypot(sun[0], sun[2]) || 1e-6, dx = sun[0] / flat, dz = sun[2] / flat, wide = Math.abs(dx) > Math.abs(dz);
  const fall = (sun[1] / flat) * (cell / Math.max(Math.abs(dx), Math.abs(dz))), slope = wide ? dz / Math.abs(dx) : dx / Math.abs(dz), dir = wide ? Math.sign(dx) : Math.sign(dz);
  // Starts at the side of the sun and goes away from it, one row at a time.
  const index = wide ? (a: number, b: number) => b * n + a : (a: number, b: number) => a * n + b;
  for (let step = 0; step < n; step++) {
    const a = dir > 0 ? n - 1 - step : step, prev = a + dir;
    for (let b = 0; b < n; b++) {
      const o = index(a, b), t = b + slope, i = Math.floor(t), f = t - i;
      if (step === 0 || i < 0 || i >= n - 1) { s[o] = outside ? outside(g.x + (wide ? a : b) * cell, g.z + (wide ? b : a) * cell) : -1e6; continue; }
      const p = index(prev, i), q = index(prev, i + 1);
      s[o] = Math.max(s[p], h[p]) * (1 - f) + Math.max(s[q], h[q]) * f - fall;
    }
  }
  return s;
}
/** Texture with the slope (x, z), the distance to the shadow and how hollow or prominent the point is. */
export function bake(g: Grid, sun: Sun, outside: ((x: number, z: number) => number) | null, soft: number) {
  const { n, h, cell } = g, s = shadowLine(g, sun, outside), out = new Uint8Array(n * n * 4), r = 3;
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * n + i, l = h[j * n + Math.max(0, i - 1)], e = h[j * n + Math.min(n - 1, i + 1)], u = h[Math.max(0, j - 1) * n + i], d = h[Math.min(n - 1, j + 1) * n + i];
    const gx = (l - e) / (2 * cell), gz = (u - d) / (2 * cell), k = 1 / Math.sqrt(1 + gx * gx + gz * gz);
    const i0 = Math.max(0, i - r), i1 = Math.min(n - 1, i + r), j0 = Math.max(0, j - r), j1 = Math.min(n - 1, j + r);
    const around = (h[j * n + i0] + h[j * n + i1] + h[j0 * n + i] + h[j1 * n + i] + h[j0 * n + i0] + h[j0 * n + i1] + h[j1 * n + i0] + h[j1 * n + i1]) / 8;
    out[o * 4] = byte(127.5 + gx * k * 127.5);
    out[o * 4 + 1] = byte(127.5 + gz * k * 127.5);
    out[o * 4 + 2] = byte(127.5 + ((h[o] - s[o]) / soft) * 127.5);
    out[o * 4 + 3] = byte(127.5 + ((h[o] - around) / (cell * r * 0.5)) * 127.5);
  }
  return { data: out, line: s };
}
export function bakeAll(w: { near: Grid; mid: Grid; far: Grid }, sun: Sun) {
  const from = (g: Grid, line: Float32Array) => { const s: Grid = { ...g, h: line }; return (x: number, z: number) => heightAt(s, x, z); };
  const far = bake(w.far, sun, null, 60), mid = bake(w.mid, sun, from(w.far, far.line), 16), near = bake(w.near, sun, from(w.mid, mid.line), 3);
  return { near: near.data, mid: mid.data, far: far.data, line: { ...w.near, h: near.line } as Grid };
}
