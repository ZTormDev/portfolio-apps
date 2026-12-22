// The brush: turns a line with a width into the marks a sign painter would leave.
import { tone } from "./color";
import { Geo, type Step } from "./geo";
import type { Style, Tip } from "./model";

/** One mark of paint. */
export type Mark = {
  g: Geo;
  c: string;
  a?: number;
  /** Blend to a second colour: from, to, colour. `r` makes it circular around the first point, plain up to that part of the way. */
  to?: { x0: number; y0: number; x1: number; y1: number; c: string; r?: number };
  odd?: boolean;
  clip?: Geo[];
  /** Thickness of the paint, for the enamel. Shadows have none. */
  h: number;
  /** How much this coat hides the relief of what is underneath, 0–1. */
  coat?: number;
  /** Lines left by the hairs of the brush. */
  hair?: Geo;
  hairW?: number;
  /** Outline width, when the mark is a plain line. */
  w?: number;
  /** Fill and outline at once. */
  both?: boolean;
};

const TIPS: Record<Tip, (u: number) => number> = {
  filete: (u) => 0.1 + 0.9 * Math.sin(Math.PI * Math.min(1, u ** 0.85)) ** 0.75,
  gota: (u) => (u < 0.74 ? 0.06 + 0.94 * Math.sin((u / 0.74) * (Math.PI / 2)) ** 1.25 : Math.sqrt(Math.max(0, 1 - ((u - 0.74) / 0.26) ** 2)) * 0.98 + 0.02),
  latigo: (u) => (u < 0.1 ? Math.sqrt(1 - (1 - u / 0.1) ** 2) : (1 - (u - 0.1) / 0.9) ** 0.85) + 0.02,
  parejo: () => 1,
};
export function dress(line: Step[], width: number, tip: Tip): Step[] {
  const f = TIPS[tip];
  for (const p of line) p.r = Math.max(0.05, (p.r * width * f(p.u)) / 2);
  return line;
}

/** Half width on each side, kept short of the centre of tight turns so the edge never folds. */
function reach(line: Step[]) {
  const n = line.length, left = new Float32Array(n), right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], ds = b.s - a.s || 1;
    const k = Math.asin(Math.max(-1, Math.min(1, a.tx * b.ty - a.ty * b.tx))) / ds, max = k ? 0.97 / Math.abs(k) : Infinity;
    left[i] = k > 0 ? Math.min(line[i].r, max) : line[i].r;
    right[i] = k < 0 ? Math.min(line[i].r, max) : line[i].r;
  }
  return { left, right };
}

function cap(out: number[], p: Step, r: number, side: 1 | -1, back: boolean) {
  if (r < 0.4) { out.push(p.x + (back ? -p.tx : p.tx) * r, p.y + (back ? -p.ty : p.ty) * r); return; }
  const steps = 5, base = Math.atan2(p.ty, p.tx);
  for (let i = 1; i < steps; i++) {
    const a = back ? base - (side * Math.PI) / 2 - side * (i / steps) * Math.PI : base + (side * Math.PI) / 2 - side * (i / steps) * Math.PI;
    out.push(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
  }
}

/** Outline of the whole stroke. */
export function outline(line: Step[], g = new Geo()) {
  const { left, right } = reach(line), n = line.length, p: number[] = [];
  for (let i = 0; i < n; i++) p.push(line[i].x - line[i].ty * left[i], line[i].y + line[i].tx * left[i]);
  cap(p, line[n - 1], line[n - 1].r, 1, false);
  for (let i = n - 1; i >= 0; i--) p.push(line[i].x + line[i].ty * right[i], line[i].y - line[i].tx * right[i]);
  cap(p, line[0], line[0].r, 1, true);
  return g.loop(p);
}

export type Paint = Pick<Style, "light" | "shade"> & { c: string; c2: string | null; depth: number; cast: string; flip?: boolean };

/** Paints a stroke as if it were a tube lit from `L`: cast shadow, colour, shade and highlight. */
export function tube(line: Step[], p: Paint, L: readonly [number, number], under: Mark[], over: Mark[]) {
  const n = line.length;
  if (n < 2) return;
  let widest = 0;
  for (const s of line) if (s.r > widest) widest = s.r;
  const body = outline(line), { left, right } = reach(line), a = line[0], b = line[n - 1];
  if (p.depth > 0) under.push({ g: body.shift(-L[0] * p.depth, -L[1] * p.depth), c: p.cast, a: 0.5, h: 0 });

  const hair = new Geo(), hairs = widest > 5 ? [-0.72, -0.42, -0.1, 0.2, 0.5, 0.78] : widest > 2 ? [-0.4, 0.3] : [];
  const off = (i: number, v: number): [number, number] => {
    const s = line[i], r = v > 0 ? left[i] * v : right[i] * v;
    return [s.x - s.ty * r, s.y + s.tx * r];
  };
  hairs.forEach((v, h) => {
    for (let i = (h * 2) % 3; i < n - ((h * 5) % 4); i++) { const [x, y] = off(i, v); if (i === (h * 2) % 3) hair.move(x, y); else hair.line(x, y); }
  });
  const far = Math.hypot(b.x - a.x, b.y - a.y) > widest;
  const m = line[n >> 1], end = far ? b : m;
  over.push({
    g: body, c: p.c, h: 1, coat: 0.62, hair: hairs.length ? hair : undefined, hairW: widest * 0.09,
    to: p.c2 ? { x0: a.x, y0: a.y, x1: end.x, y1: end.y, c: p.c2 } : undefined,
  });
  if (widest < 1.1) return;

  // How much each point faces the light, across the stroke.
  const face = line.map((s) => -s.ty * L[0] + s.tx * L[1]);
  const band = (min: number, least: number, edge: (i: number, k: number, q: number) => [number, number], c: string, alpha: number, extra?: (i: number, sign: number) => void) => {
    const g = new Geo();
    for (let i = 0; i < n; ) {
      const sign = Math.sign(face[i]);
      if (Math.abs(face[i]) <= min) { i++; continue; }
      let j = i;
      while (j + 1 < n && Math.sign(face[j + 1]) === sign && Math.abs(face[j + 1]) > min) j++;
      if (j - i >= least) {
        const A: number[] = [], B: number[] = [];
        for (let t = i; t <= j; t++) {
          const [v0, v1] = edge(t, face[t], (t - i) / (j - i)), [x0, y0] = off(t, v0), [x1, y1] = off(t, v1);
          A.push(x0, y0);
          B.unshift(x1, y1);
        }
        g.loop(A.concat(B));
        extra?.(j, sign);
      }
      i = j + 1;
    }
    if (g.d.length) over.push({ g, c, a: alpha, h: 0.35 });
  };
  const dark = tone(p.c, -0.52), pale = tone(p.c2 ?? p.c, 0.78);
  if (p.shade > 0) {
    const from = 0.62 - p.shade * 0.42;
    band(from, 2, (_, k, q) => {
      const s = Math.sign(k), edge = Math.min(0.99, from / Math.abs(k)), soft = Math.min(1, Math.min(q, 1 - q) * 7);
      return [-s, -s * (1 - (1 - edge) * soft)];
    }, dark, 0.35 + p.shade * 0.4);
  }
  if (p.light > 0) {
    const dots = new Geo();
    band(0.3, 5, (_, k, q) => {
      const s = Math.sign(k), mid = s * (0.3 + 0.24 * Math.abs(k)), half = 0.115 * p.light * Math.sin(Math.PI * q) ** 0.6 * (0.55 + 0.45 * Math.abs(k));
      return [mid - half, mid + half];
    }, pale, 0.95, (i, sign) => {
      // The little dot that closes the highlight.
      const t = Math.min(n - 1, i + 1 + Math.round(n * 0.035)), r = line[t].r * 0.1 * p.light;
      if (t < n - 1 && r > 0.35) { const [x, y] = off(t, sign * 0.42); dots.dot(x, y, r); }
    });
    if (dots.d.length) over.push({ g: dots, c: pale, a: 0.95, h: 0.35 });
  }
}

/** Keeps the first `q` of a stroke, for painting it bit by bit. */
export function part(line: Step[], q: number): Step[] {
  if (q >= 1) return line;
  const end = line[line.length - 1].s * q, out = line.filter((p) => p.s <= end);
  return out.length > 1 ? out : line.slice(0, 2);
}
