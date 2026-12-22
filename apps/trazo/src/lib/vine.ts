// Grows a scroll along a line: stem, spiral, leaves, side shoots and beads.
import { type Mark, type Paint, part, tube } from "./brush";
import { mix } from "./color";
import { curl, Geo, sample, type Step, type Sub } from "./geo";
import { dice, type Style, type Vine } from "./model";

type Stroke = { line: Step[]; c: string; c2: string | null; t0: number; t1: number };
type Bead = { x: number; y: number; r: number; t: number };

const swell = (u: number, from: number, peak: number, to: number) => (u < peak ? from + (1 - from) * Math.sin((u / peak) * (Math.PI / 2)) : 1 + (to - 1) * ((u - peak) / (1 - peak)) ** 1.4);
/** Leaf width: thin at the stem, full near the tip, closed in a round end. */
const leafy = (u: number) => (u < 0.62 ? 0.16 + 0.84 * Math.sin((u / 0.62) * (Math.PI / 2)) ** 1.1 : Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.38) ** 2.4)));

export function growVine(subs: Sub[], v: Vine, style: Style) {
  const strokes: Stroke[] = [], leaves: Stroke[] = [], beads: Bead[] = [], rnd = dice(v.seed);
  const c = style.fill ?? style.line ?? "#ffffff", c2 = style.fill2 ?? c, half = mix(c, c2, 0.5);

  const leaf = (p: Step, side: number, size: number, lean: number, len: number, t: number, hook = 1) => {
    const a = Math.atan2(p.ty, p.tx) + side * lean, L = size * len, n = 18;
    const line = curl(p.x - p.tx * size * 0.35, p.y - p.ty * size * 0.35, a, L, (-side * 0.5) / L, (side * 3.9 * hook) / L, n, 1.5);
    const w = size * (0.5 + 0.06 * len);
    for (const s of line) s.r = Math.max(0.05, w * leafy(s.u));
    leaves.push({ line, c: half, c2, t0: t, t1: t + 0.16 });
    return line[n];
  };
  const clump = (p: Step, side: number, size: number, t: number, count = 3) => {
    if (count > 2) leaf(p, side, size * 0.72, 1.35, 2.3, t + 0.08, 0.8);
    if (count > 1) leaf(p, side, size * 0.95, 0.86, 3.4, t + 0.05, 0.9);
    const end = leaf(p, side, size * 1.12, 0.36, 4.8, t);
    if (v.beads > rnd()) {
      let r = size * 0.24, d = size * 0.7;
      const a = Math.atan2(end.ty, end.tx) - side * 1.75;
      for (let i = 0; i < 3; i++) {
        beads.push({ x: end.x + Math.cos(a + side * i * 0.12) * (size * 0.35 + d), y: end.y + Math.sin(a + side * i * 0.12) * (size * 0.35 + d), r, t: t + 0.18 + i * 0.02 });
        d += r * 2.5; r *= 0.72;
      }
    }
  };

  /** A stem that ends rolled up. */
  const stem = (body: Step[], size: number, t0: number, span: number, depth: number, start: number) => {
    const last = body[body.length - 1], from = body[Math.floor(body.length * 0.72)];
    const bend = Math.asin(Math.max(-1, Math.min(1, from.tx * last.ty - from.ty * last.tx))) / (last.s - from.s || 1);
    const side = Math.abs(bend) * size > 0.004 ? Math.sign(bend) : v.seed % 2 ? 1 : -1;
    const R = size * (2.4 + 1.5 * v.curl), k0 = side * Math.max(Math.min(Math.abs(bend), 1 / R), 0.35 / R), k1 = side / (size * 0.62);
    const turns = Math.PI * 2 * (0.55 + 0.72 * v.curl), len = (turns * Math.log(k1 / k0)) / Math.abs(k1 - k0);
    const roll = curl(last.x, last.y, Math.atan2(last.ty, last.tx), len, k0, k1, Math.ceil(turns * 9), 0);
    const L = last.s, line = body.concat(roll.slice(1).map((p) => ({ ...p, s: p.s + L }))), total = L + len;
    const peak = Math.min(0.8, Math.max(0.35, (L / total) * 0.85));
    for (const p of line) { p.u = p.s / total; p.r = (size / 2) * swell(p.u, start, peak, 0.42) * (p.r || 1); }
    strokes.push({ line, c, c2, t0, t1: t0 + span });
    const tip = line[line.length - 1];
    beads.push({ x: tip.x + tip.tx * size * 0.16, y: tip.y + tip.ty * size * 0.16, r: size * 0.4, t: t0 + span });

    // Leaves: closer together towards the spiral, larger on the outer side of each turn.
    const gap = size * (7.4 - 4.6 * v.leaves);
    let s = depth ? size * 1.6 : size * (1.4 + rnd()), flip = side, count = 0;
    while (v.leaves > 0.02 && s < total - size * 3.1) {
      const i = line.findIndex((p) => p.s >= s), p = line[i], q = line[Math.min(line.length - 1, i + 4)], o = line[Math.max(0, i - 4)];
      const k = Math.asin(Math.max(-1, Math.min(1, o.tx * q.ty - o.ty * q.tx))) / (q.s - o.s || 1), t = t0 + span * p.u, rolled = p.s > L;
      const tight = Math.abs(k) * size > 0.11, out = tight ? -Math.sign(k) : flip;
      const grown = size * v.leaf * (0.5 + 0.5 * Math.min(1, p.u / 0.5)) * (rolled ? 1 - 0.5 * ((p.s - L) / len) : 1);
      count++;
      if (!depth && !rolled && !tight && count % 2 === 0 && rnd() < v.branch * 1.3) {
        const small = size * 0.66, a = Math.atan2(p.ty, p.tx) + out * 0.5;
        const shoot = curl(p.x, p.y, a, small * (4.4 + rnd() * 2), (-out * 0.25) / (small * 5), (out * 0.9) / (small * 5), 14);
        stem(shoot, small, t, 0.3, 1, 0.5);
      } else clump(p, out, grown, t, rolled ? 2 : tight || depth ? 2 : 3);
      if (!tight && !depth && rnd() < 0.75) leaf(p, -out, grown * 0.72, 0.6, 2.6, t + 0.06);
      flip = -flip;
      s += gap * (0.75 + rnd() * 0.45) * (rolled ? 0.62 : 1);
    }
  };

  for (const sub of subs) {
    if (sub.k.length < 2) continue;
    const body = sample(sub, 0.8);
    if (body[body.length - 1].s < v.size) continue;
    if (v.both) {
      const back = sample({ closed: false, k: sub.k.map((k) => ({ ...k, ix: k.ox, iy: k.oy, ox: k.ix, oy: k.iy })).reverse() }, 0.8);
      const mid = body[body.length - 1].s * 0.45;
      const half = back.filter((p) => p.s >= mid), s0 = half[0].s, long = half[half.length - 1].s - s0;
      stem(half.map((p) => ({ ...p, s: p.s - s0, u: (p.s - s0) / long })), v.size * 0.94, 0, 0.72, 0, 0.7);
    }
    stem(body, v.size, 0, 0.8, 0, v.both ? 0.75 : 0.12);
  }
  return { strokes, leaves, beads, last: 1.2 };
}

export function vineMarks(subs: Sub[], v: Vine, style: Style, L: readonly [number, number], q: number, under: Mark[], over: Mark[]) {
  const { strokes, leaves, beads, last } = growVine(subs, v, style), now = q * last;
  const paint = (s: Stroke): Paint => ({ c: s.c, c2: s.c2, light: style.light, shade: style.shade, depth: style.depth, cast: style.cast });
  for (const s of [...leaves, ...strokes.slice().reverse()]) {
    const p = (now - s.t0) / (s.t1 - s.t0);
    if (q < 1 && p <= 0) continue;
    tube(q < 1 ? part(s.line, p) : s.line, paint(s), L, under, over);
  }
  const c = style.line ?? "#ffffff", balls = new Geo(), shine = new Geo(), shadow = new Geo(), dark = new Geo();
  for (const b of beads) {
    if (q < 1 && now < b.t) continue;
    balls.dot(b.x, b.y, b.r);
    shadow.dot(b.x - L[0] * style.depth, b.y - L[1] * style.depth, b.r);
    if (b.r > 2) {
      shine.dot(b.x + L[0] * b.r * 0.4, b.y + L[1] * b.r * 0.4, b.r * 0.26, b.r * 0.16, Math.atan2(L[1], L[0]) + Math.PI / 2);
      dark.dot(b.x - L[0] * b.r * 0.12, b.y - L[1] * b.r * 0.12, b.r * 0.88).dot(b.x + L[0] * b.r * 0.12, b.y + L[1] * b.r * 0.12, b.r * 0.84);
    }
  }
  if (!balls.d.length) return;
  if (style.depth) under.push({ g: shadow, c: style.cast, a: 0.5, h: 0 });
  over.push({ g: balls, c, h: 1.1 });
  if (style.shade) over.push({ g: dark, c: mix(c, "#000000", 0.45), a: style.shade * 0.55, h: 0, odd: true });
  if (style.light) over.push({ g: shine, c: "#ffffff", a: 0.95, h: 0.35 });
}
