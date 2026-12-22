// Ready-made shapes: boxes with sign corners, ovals, stars, flowers and ribbons.
import { type Mark, tube } from "./brush";
import { tone } from "./color";
import { addTo, at, type Box, emptyBox, Geo, knot, type Knot, type M, moveSubs, mul, sample, subsGeo, turn, type Sub } from "./geo";
import { dice, type Shape, type Style } from "./model";

type Dir = readonly [number, number];
const K = 0.5523;

/** Outline of the simple shapes, centred on the origin. */
export function shapeSubs(s: Shape): Sub[] {
  const w = s.w / 2, h = s.h / 2;
  if (s.type === "oval") return [{ closed: true, k: [knot(w, 0, 0, -h * K), knot(0, h, w * K, 0), knot(-w, 0, 0, h * K), knot(0, -h, -w * K, 0)] }];
  if (s.type === "star") {
    const k: Knot[] = [], n = s.points;
    for (let i = 0; i < n * 2; i++) {
      const a = (i / n) * Math.PI - Math.PI / 2, r = i % 2 ? 1 - s.deep : 1, x = Math.cos(a) * w * r, y = Math.sin(a) * h * r;
      const t = (s.soft * Math.PI * r) / n / 1.6;
      k.push(knot(x, y, Math.sin(a) * w * t, -Math.cos(a) * h * t));
    }
    return [{ closed: true, k }];
  }
  if (s.type === "rect") {
    const r = Math.min(s.r, w, h);
    if (r < 0.01) return [{ closed: true, k: [knot(-w, -h), knot(w, -h), knot(w, h), knot(-w, h)] }];
    const k: Knot[] = [], c = r * K;
    // Each corner has two nodes: where the edge ends and where the next one starts.
    for (const [sx, sy] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
      const flat: [number, number] = [sx * (w - r), sy * h], side: [number, number] = [sx * w, sy * (h - r)];
      const [a, b] = sx * sy < 0 ? [flat, side] : [side, flat], da = sx * sy < 0 ? [sx, 0] : [0, sy], db = sx * sy < 0 ? [0, sy] : [sx, 0];
      if (s.corner === "cut") k.push(knot(...a), knot(...b));
      else if (s.corner === "round") k.push(knot(...a, 0, 0, da[0] * c, da[1] * c), knot(...b, db[0] * c, db[1] * c, 0, 0));
      else k.push(knot(...a, 0, 0, -db[0] * -c * -1, -db[1] * -c * -1), knot(...b, -da[0] * c, -da[1] * c, 0, 0));
    }
    return [{ closed: true, k }];
  }
  return [];
}

/** Paints a closed shape: outline, block shadow, colour, inner shade and highlight. */
export function plate(S: Geo, style: Style, L: Dir, step: number, under: Mark[], over: Mark[], hairs = true) {
  const { fill, fill2, line, depth, cast } = style, box = S.box(), wide = line && fill ? style.width * 2 : 0;
  if (depth > 0) block(S, [-L[0] * depth, -L[1] * depth], cast, wide, under);
  if (line && fill) over.push({ g: S, c: line, w: wide, h: 1, coat: 0.86 });
  if (!fill) return;
  over.push({
    g: S, c: fill, h: 1.7, coat: 0.86,
    to: fill2 ? { x0: box.x0, y0: box.y0, x1: box.x0, y1: box.y1, c: fill2 } : undefined,
    hair: hairs ? sweep(box, step) : undefined, hairW: step * 0.16,
  });
  const all: Box = { x0: box.x0 - 99, y0: box.y0 - 99, x1: box.x1 + 99, y1: box.y1 + 99 };
  if (style.shade > 0) over.push({ g: new Geo().rect(all).add(S.shift(L[0] * step * 1.7, L[1] * step * 1.7)), odd: true, clip: [S], c: tone(fill2 ?? fill, -0.42), a: 0.2 + style.shade * 0.55, h: 0.2 });
  if (style.light > 0) {
    const a = step * 1.05, b = a + step * 0.75 * style.light;
    over.push({ g: new Geo().rect(all).add(S.shift(-L[0] * b, -L[1] * b)), odd: true, clip: [S, S.shift(-L[0] * a, -L[1] * a)], c: tone(fill, 0.85), a: 0.95, h: 0.35 });
  }
}

/** Long strokes of a wide brush across a flat area. They only show in the enamel. */
function sweep(b: Box, step: number) {
  const g = new Geo(), rnd = dice(Math.round(b.x1 - b.x0) + 7), gap = Math.max(step * 1.3, (b.y1 - b.y0) / 60);
  for (let y = b.y0 + gap * rnd(); y < b.y1; y += gap * (0.6 + rnd())) {
    const x = b.x0 + (b.x1 - b.x0) * rnd() * 0.6, l = (b.x1 - b.x0) * (0.2 + rnd() * 0.6);
    g.move(x, y).quad(x + l / 2, y + (rnd() - 0.5) * gap, Math.min(b.x1, x + l), y);
  }
  return g;
}

/** The solid shadow of painted letters, with one tone for each side. */
function block(S: Geo, D: Dir, cast: string, wide: number, under: Mark[]) {
  const black = cast === "#000000", rings = flat(S);
  let big = 0, way = 1;
  for (const r of rings) { const a = area(r); if (Math.abs(a) > Math.abs(big)) { big = a; way = Math.sign(a); } }
  const back = S.shift(D[0], D[1]), side = new Geo(), low = new Geo();
  for (const r of rings) {
    const n = r.length / 2, kind: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ex = r[2 * j] - r[2 * i], ey = r[2 * j + 1] - r[2 * i + 1], c = (ex * D[1] - ey * D[0]) * way;
      kind.push((c > 0 ? 0 : 2) + (Math.abs(ex) > Math.abs(ey) ? 1 : 0));
    }
    let start = 0;
    while (start < n && kind[start] === kind[(start + n - 1) % n]) start++;
    if (start === n) start = 0;
    for (let i = 0; i < n; ) {
      let j = i;
      while (j + 1 < n && kind[(start + j + 1) % n] === kind[(start + i) % n]) j++;
      const g = kind[(start + i) % n] < 2 ? back : kind[(start + i) % n] === 3 ? low : side, pts: number[] = [];
      for (let t = i; t <= j + 1; t++) { const q = (start + t) % n; pts.push(r[2 * q], r[2 * q + 1]); }
      const strip = pts.slice();
      for (let t = pts.length - 2; t >= 0; t -= 2) strip.push(pts[t] + D[0], pts[t + 1] + D[1]);
      const fwd = area(strip) * way > 0;
      for (let t = 0; t < strip.length; t += 2) { const o = fwd ? t : strip.length - 2 - t; if (t) g.line(strip[o], strip[o + 1]); else g.move(strip[o], strip[o + 1]); }
      g.close();
      i = j + 1;
    }
  }
  if (black) { under.push({ g: back.add(side).add(low), c: cast, a: 0.5, h: 0, ...(wide ? { w: wide, both: true } : {}) }); return; }
  const w = wide ? { w: wide, both: true } : {};
  under.push({ g: back, c: cast, h: 1, coat: 0.86, ...w }, { g: side, c: tone(cast, 0.16), h: 0, ...w }, { g: low, c: tone(cast, -0.22), h: 0, ...w });
}
const area = (r: number[]) => { let a = 0; for (let i = 0, n = r.length; i < n; i += 2) a += r[i] * r[(i + 3) % n] - r[(i + 2) % n] * r[i + 1]; return a / 2; };

/** Straight-sided version of an outline. */
export function flat(S: Geo): number[][] {
  const out: number[][] = [], { d } = S;
  let r: number[] = [], x = 0, y = 0;
  S.each((k, i) => {
    if (k === 0) { r = [d[i], d[i + 1]]; out.push(r); }
    else if (k === 1) r.push(d[i], d[i + 1]);
    else if (k === 2 || k === 3) {
      const n = k === 3 ? 8 : 5;
      for (let j = 1; j <= n; j++) {
        const t = j / n, q = 1 - t;
        if (k === 3) r.push(q * q * q * x + 3 * q * q * t * d[i] + 3 * q * t * t * d[i + 2] + t * t * t * d[i + 4], q * q * q * y + 3 * q * q * t * d[i + 1] + 3 * q * t * t * d[i + 3] + t * t * t * d[i + 5]);
        else r.push(q * q * x + 2 * q * t * d[i] + t * t * d[i + 2], q * q * y + 2 * q * t * d[i + 1] + t * t * d[i + 3]);
      }
    } else {
      const n = r.length;
      if (n > 4 && Math.hypot(r[0] - r[n - 2], r[1] - r[n - 1]) < 1e-3) r.length = n - 2;
      return;
    }
    x = r[r.length - 2]; y = r[r.length - 1];
  });
  return out.filter((p) => p.length > 5);
}

/** A rose of round petals, each with a dark heart and a light rim. */
export function flower(s: Shape & { type: "flower" }, m: M, style: Style, L: Dir, q: number, under: Mark[], over: Mark[]) {
  const R = s.w / 2, ky = s.h / s.w, rnd = dice(s.seed), base = style.fill ?? "#e0307a", rim = style.fill2 ?? tone(base, 0.4), g = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const put = (x: number, y: number) => at(m, x, y * ky), O = put(0, 0), shadow = new Geo(), count = s.rows * s.petals + 1;
  let done = 0;
  for (let row = 0; row < s.rows; row++) {
    const r = R * (1 - (row / s.rows) * 0.66), n = Math.max(3, s.petals - row), a0 = row * 0.5 + rnd() * 0.5, order = Array.from({ length: n }, (_, i) => i);
    for (const i of order) {
      if (q < 1 && done++ / count > q) return;
      const a = a0 + (i / n) * Math.PI * 2, half = (Math.PI / n) * 1.22, T = mul(m, [1, 0, 0, ky, 0, 0]), spin = mul(T, turn(a)), wob = 0.94 + rnd() * 0.1;
      const w = Math.min(r * 0.95, Math.sin(half) * r * 1.02);
      const petal = subsGeo(moveSubs(spin, [{ closed: true, k: [
        knot(0, 0, r * 0.12, w * 0.5, r * 0.12, -w * 0.5), knot(r * 0.62, -w * 0.94, -r * 0.26, w * 0.05, r * 0.24, -w * 0.04),
        knot(r * 0.95 * wob, -w * 0.3, r * 0.03, -w * 0.3, -r * 0.02, w * 0.2), knot(r * 0.95 * wob, w * 0.32, -r * 0.02, -w * 0.2, r * 0.03, w * 0.32), knot(r * 0.6, w * 0.94, r * 0.24, w * 0.03, -r * 0.26, -w * 0.05),
      ] }]));
      shadow.add(petal);
      const tip = at(spin, r, 0);
      over.push({ g: petal, c: tone(base, -0.62), w: R * 0.045 * g, a: 0.55, h: 0 });
      over.push({ g: petal, c: tone(base, -0.3), to: { x0: O.x, y0: O.y, x1: tip.x, y1: tip.y, c: rim, r: 0.42 }, h: 1, coat: 0.86 });
      // Rim light and two veins.
      const arc = moveSubs(spin, [{ closed: false, k: [knot(r * 0.62, -w * 0.74, -r * 0.1, 0, r * 0.18, -w * 0.02), knot(r * 0.87 * wob, 0, 0, -w * 0.34), knot(r * 0.62, w * 0.74, r * 0.18, w * 0.02)] }]);
      const edge = sample(arc[0]);
      for (const p of edge) p.r = R * 0.034 * g * Math.sin(Math.PI * p.u) ** 0.7 * (0.35 + 0.65 * Math.max(0, p.ty * L[0] - p.tx * L[1])) + 0.05;
      if (style.light) tube(edge, { c: tone(rim, 0.8), c2: null, light: 0, shade: 0, depth: 0, cast: "#000000" }, L, under, over);
      if (style.shade) for (const v of [-0.34, 0.02, 0.36]) {
        const vein = sample({ closed: false, k: moveSubs(spin, [{ closed: false, k: [knot(r * 0.2, v * w * 0.4, 0, 0, r * 0.16, v * w * 0.1), knot(r * (0.56 - Math.abs(v) * 0.2), v * w * 1.25, -r * 0.14, -v * w * 0.3)] }])[0].k });
        for (const p of vein) p.r = R * 0.022 * g * (1 - p.u) ** 0.7 + 0.03;
        tube(vein, { c: tone(base, -0.58), c2: null, light: 0, shade: 0, depth: 0, cast: "#000000" }, L, under, over);
      }
    }
  }
  if (style.depth) under.push({ g: shadow.shift(-L[0] * style.depth, -L[1] * style.depth), c: style.cast, a: 0.5, h: 0 });
  const c = style.line ?? "#ffd21f", ball = new Geo(), dots = new Geo(), shine = new Geo(), b = R * 0.15 * g;
  ball.dot(O.x, O.y, b);
  for (let i = 0; i < 9; i++) { const p = put(Math.cos(i * 0.7) * R * 0.23, Math.sin(i * 0.7) * R * 0.23); dots.dot(p.x, p.y, R * 0.032 * g); }
  shine.dot(O.x + L[0] * b * 0.42, O.y + L[1] * b * 0.42, b * 0.3, b * 0.18, Math.atan2(L[1], L[0]) + Math.PI / 2);
  over.push({ g: ball, c: tone(c, -0.35), w: b * 0.25, h: 0 }, { g: ball, c, to: { x0: O.x + L[0] * b * 0.4, y0: O.y + L[1] * b * 0.4, x1: O.x - L[0] * b, y1: O.y - L[1] * b, c: tone(c, -0.4), r: 0.01 }, h: 1.2 }, { g: dots, c, h: 1 }, { g: shine, c: "#ffffff", a: 0.95, h: 0.3 });
}

/** A painted ribbon with folded ends. */
export function band(s: Shape & { type: "band" }, m: M, style: Style, L: Dir, step: number, under: Mark[], over: Mark[]) {
  const { w, h } = s, angle = s.arc * Math.PI, R = angle ? w / angle : 0, f = h * 0.62, drop = h * 0.3, c = style.fill ?? "#ffffff";
  const put = (x: number, y: number) => {
    if (!R) return at(m, x, y);
    const t = x / R;
    return at(m, (R - y) * Math.sin(t), R - (R - y) * Math.cos(t));
  };
  const strip = (x0: number, x1: number, y: number, notch = 0, g = new Geo(), hh = h / 2) => {
    const n = 22, pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= n; i++) pts.push(put(x0 + ((x1 - x0) * i) / n, y - hh));
    if (notch) pts.push(put(x1 - notch, y));
    for (let i = n; i >= 0; i--) pts.push(put(x0 + ((x1 - x0) * i) / n, y + hh));
    pts.forEach((p, i) => (i ? g.line(p.x, p.y) : g.move(p.x, p.y)));
    return g.close();
  };
  const flat: Style = { ...style, line: null }, tail: Style = { ...flat, fill: tone(c, -0.14), fill2: style.fill2 && tone(style.fill2, -0.14) }, reach = s.tails * h;
  for (const side of [-1, 1]) {
    plate(strip(side * (w / 2 - f), side * (w / 2 + reach), drop, side * h * 0.42), tail, L, step, under, over, false);
    const a = put((side * w) / 2, h / 2), b = put(side * (w / 2 - f), h / 2), d = put(side * (w / 2 - f), h / 2 + drop);
    over.push({ g: new Geo().move(a.x, a.y).line(b.x, b.y).line(d.x, d.y).close(), c: tone(c, -0.55), h: 0.6 });
  }
  plate(strip(-w / 2, w / 2, 0), flat, L, step, under, over, false);
  if (!style.line) return;
  const lines = new Geo(), t = h * 0.035;
  strip(-w / 2 + h * 0.14, w / 2 - h * 0.14, -h / 2 + h * 0.13, 0, lines, t);
  strip(-w / 2 + h * 0.14, w / 2 - h * 0.14, h / 2 - h * 0.13, 0, lines, t);
  over.push({ g: lines, c: style.line, h: 0.6 });
}
export const shapeBox = (s: Shape, m: M): Box => {
  const b = emptyBox();
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = at(m, (x * s.w) / 2, (y * s.h) / 2); addTo(b, p.x, p.y); }
  return b;
};
