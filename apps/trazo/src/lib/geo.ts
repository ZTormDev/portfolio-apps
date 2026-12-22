// Points, matrices, path commands, Bézier sampling and curve fitting.
export type V = { x: number; y: number };
export type M = readonly [number, number, number, number, number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number };

/** A path node. Handles are offsets from the node; `w` multiplies the stroke width there. */
export type Knot = { x: number; y: number; ix: number; iy: number; ox: number; oy: number; w: number };
export type Sub = { k: Knot[]; closed: boolean };

export const ID: M = [1, 0, 0, 1, 0, 0];
export const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
export const at = (m: M, x: number, y: number): V => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
export const inv = (m: M): M => {
  const d = m[0] * m[3] - m[1] * m[2] || 1e-9;
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
};
export const move = (x: number, y: number): M => [1, 0, 0, 1, x, y];
export const turn = (a: number, cx = 0, cy = 0): M => {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
};
export const scale = (sx: number, sy: number, cx = 0, cy = 0): M => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy];
export const grow = (m: M) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

export const knot = (x: number, y: number, ix = 0, iy = 0, ox = -ix, oy = -iy, w = 1): Knot => ({ x, y, ix, iy, ox, oy, w });
export const moveKnot = (m: M, k: Knot): Knot => {
  const p = at(m, k.x, k.y);
  return {
    x: p.x, y: p.y, w: k.w,
    ix: m[0] * k.ix + m[2] * k.iy, iy: m[1] * k.ix + m[3] * k.iy,
    ox: m[0] * k.ox + m[2] * k.oy, oy: m[1] * k.ox + m[3] * k.oy,
  };
};
export const moveSubs = (m: M, subs: Sub[]): Sub[] => subs.map((s) => ({ closed: s.closed, k: s.k.map((k) => moveKnot(m, k)) }));

export const emptyBox = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
export const addTo = (b: Box, x: number, y: number) => {
  if (x < b.x0) b.x0 = x;
  if (y < b.y0) b.y0 = y;
  if (x > b.x1) b.x1 = x;
  if (y > b.y1) b.y1 = y;
};
export const join = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
export const meets = (a: Box, b: Box) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** Path commands in one flat list: 0 move, 1 line, 2 quadratic, 3 cubic, 4 close. */
export class Geo {
  d: number[] = [];
  private cached: Path2D | null = null;
  move(x: number, y: number) { this.d.push(0, x, y); return this; }
  line(x: number, y: number) { this.d.push(1, x, y); return this; }
  quad(a: number, b: number, x: number, y: number) { this.d.push(2, a, b, x, y); return this; }
  cubic(a: number, b: number, c: number, e: number, x: number, y: number) { this.d.push(3, a, b, c, e, x, y); return this; }
  close() { this.d.push(4); return this; }

  /** Runs through every command; `f` gets the kind and its coordinates. */
  each(f: (kind: number, i: number) => void) {
    const { d } = this;
    for (let i = 0; i < d.length; ) {
      f(d[i], i + 1);
      i += d[i] === 4 ? 1 : d[i] === 3 ? 7 : d[i] === 2 ? 5 : 3;
    }
    return this;
  }
  get path() {
    if (this.cached) return this.cached;
    const p = new Path2D(), { d } = this;
    this.each((k, i) => {
      if (k === 0) p.moveTo(d[i], d[i + 1]);
      else if (k === 1) p.lineTo(d[i], d[i + 1]);
      else if (k === 2) p.quadraticCurveTo(d[i], d[i + 1], d[i + 2], d[i + 3]);
      else if (k === 3) p.bezierCurveTo(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5]);
      else p.closePath();
    });
    return (this.cached = p);
  }
  svg(places = 1) {
    const f = 10 ** places, n = (v: number) => String(Math.round(v * f) / f), out: string[] = [], { d } = this;
    this.each((k, i) => {
      const len = k === 4 ? 0 : k === 3 ? 6 : k === 2 ? 4 : 2, nums: string[] = [];
      for (let j = 0; j < len; j++) nums.push(n(d[i + j]));
      out.push("MLQCZ"[k] + nums.join(" "));
    });
    return out.join("");
  }
  box(into = emptyBox()) {
    const { d } = this;
    this.each((k, i) => {
      const len = k === 4 ? 0 : k === 3 ? 6 : k === 2 ? 4 : 2;
      for (let j = 0; j < len; j += 2) addTo(into, d[i + j], d[i + j + 1]);
    });
    return into;
  }
  shift(dx: number, dy: number) {
    const g = new Geo();
    g.d = this.d.slice();
    this.each((k, i) => {
      const len = k === 4 ? 0 : k === 3 ? 6 : k === 2 ? 4 : 2;
      for (let j = 0; j < len; j += 2) { g.d[i + j] += dx; g.d[i + j + 1] += dy; }
    });
    return g;
  }
  add(g: Geo) { for (const n of g.d) this.d.push(n); return this; }
  rect(b: Box) { return this.move(b.x0, b.y0).line(b.x1, b.y0).line(b.x1, b.y1).line(b.x0, b.y1).close(); }
  dot(x: number, y: number, r: number, ry = r, a = 0) {
    const K = 0.5523, m = mul(move(x, y), turn(a)), p = (u: number, v: number) => at(m, u * r, v * ry);
    const c = [p(1, 0), p(1, K), p(K, 1), p(0, 1), p(-K, 1), p(-1, K), p(-1, 0), p(-1, -K), p(-K, -1), p(0, -1), p(K, -1), p(1, -K), p(1, 0)];
    this.move(c[0].x, c[0].y);
    for (let i = 1; i < 13; i += 3) this.cubic(c[i].x, c[i].y, c[i + 1].x, c[i + 1].y, c[i + 2].x, c[i + 2].y);
    return this.close();
  }
  /** A smooth closed outline through a list of points (x0, y0, x1, y1…). */
  loop(p: number[]) {
    const n = p.length / 2;
    if (n < 3) return this;
    this.move((p[0] + p[2 * n - 2]) / 2, (p[1] + p[2 * n - 1]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.quad(p[2 * i], p[2 * i + 1], (p[2 * i] + p[2 * j]) / 2, (p[2 * i + 1] + p[2 * j + 1]) / 2);
    }
    return this.close();
  }
}

export function subsGeo(subs: Sub[], g = new Geo()) {
  for (const { k, closed } of subs) {
    if (!k.length) continue;
    g.move(k[0].x, k[0].y);
    const n = k.length;
    for (let i = 1; i < n + (closed ? 1 : 0); i++) {
      const a = k[i - 1], b = k[i % n];
      if (!a.ox && !a.oy && !b.ix && !b.iy) g.line(b.x, b.y);
      else g.cubic(a.x + a.ox, a.y + a.oy, b.x + b.ix, b.y + b.iy, b.x, b.y);
    }
    if (closed) g.close();
  }
  return g;
}

/** A point along a stroke: place, unit tangent, distance from the start, position 0–1 and half width. */
export type Step = { x: number; y: number; tx: number; ty: number; s: number; u: number; r: number };

export function sample(sub: Sub, fine = 1): Step[] {
  const { k, closed } = sub, n = k.length, out: Step[] = [];
  if (n < 2) return n ? [{ x: k[0].x, y: k[0].y, tx: 1, ty: 0, s: 0, u: 0, r: k[0].w }] : [];
  let s = 0, px = k[0].x, py = k[0].y;
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const a = k[i], b = k[(i + 1) % n];
    const x1 = a.x + a.ox, y1 = a.y + a.oy, x2 = b.x + b.ix, y2 = b.y + b.iy;
    const chord = Math.hypot(b.x - a.x, b.y - a.y), cage = Math.hypot(a.ox, a.oy) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(b.ix, b.iy);
    const bend = cage > 0 ? 1 - chord / (cage + 1e-6) : 0;
    const count = Math.max(3, Math.min(60, Math.ceil((Math.sqrt(cage) * 0.8 + bend * 26) * fine)));
    for (let j = i ? 1 : 0; j <= count; j++) {
      const t = j / count, q = 1 - t;
      const x = q * q * q * a.x + 3 * q * q * t * x1 + 3 * q * t * t * x2 + t * t * t * b.x;
      const y = q * q * q * a.y + 3 * q * q * t * y1 + 3 * q * t * t * y2 + t * t * t * b.y;
      let tx = q * q * (x1 - a.x) + 2 * q * t * (x2 - x1) + t * t * (b.x - x2), ty = q * q * (y1 - a.y) + 2 * q * t * (y2 - y1) + t * t * (b.y - y2);
      let l = Math.hypot(tx, ty);
      if (l < 1e-4) {
        tx = t < 0.5 ? x2 - a.x : b.x - x1; ty = t < 0.5 ? y2 - a.y : b.y - y1; l = Math.hypot(tx, ty);
        if (l < 1e-4) { tx = b.x - a.x || 1; ty = b.y - a.y; l = Math.hypot(tx, ty); }
      }
      s += Math.hypot(x - px, y - py);
      px = x; py = y;
      out.push({ x, y, tx: tx / l, ty: ty / l, s, u: 0, r: a.w + (b.w - a.w) * t * t * (3 - 2 * t) });
    }
  }
  for (const p of out) p.u = s ? p.s / s : 0;
  return out;
}

/** A curve whose curvature grows from k0 to k1: the shape of every scroll and leaf. */
export function curl(x: number, y: number, a: number, len: number, k0: number, k1: number, n: number, power = 1): Step[] {
  const out: Step[] = [], ds = len / n;
  const same = k0 * k1 > 0 && power === 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push({ x, y, tx: Math.cos(a), ty: Math.sin(a), s: i * ds, u, r: 1 });
    const v = (i + 0.5) / n, k = same ? k0 * (k1 / k0) ** v : k0 + (k1 - k0) * v ** power;
    a += (k * ds) / 2;
    x += Math.cos(a) * ds; y += Math.sin(a) * ds;
    a += (k * ds) / 2;
  }
  return out;
}

/* ---- Freehand to Bézier (Schneider's algorithm) ---- */
type P = [number, number, number];
const unit = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

export function fit(raw: P[], error: number): Knot[] {
  const pts = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 0.01);
  if (pts.length < 2) return pts.map((p) => knot(p[0], p[1], 0, 0, 0, 0, p[2]));
  const out: Knot[] = [knot(pts[0][0], pts[0][1], 0, 0, 0, 0, pts[0][2])];
  const n = pts.length, look = (i: number, d: number) => pts[Math.max(0, Math.min(n - 1, i + d))];
  const reach = Math.min(4, n - 1);
  const t0 = unit(look(0, reach)[0] - pts[0][0], look(0, reach)[1] - pts[0][1]);
  const t1 = unit(look(n - 1, -reach)[0] - pts[n - 1][0], look(n - 1, -reach)[1] - pts[n - 1][1]);

  const emit = (c: number[], last: P) => {
    const a = out[out.length - 1];
    a.ox = c[2] - c[0]; a.oy = c[3] - c[1];
    out.push(knot(c[6], c[7], c[4] - c[6], c[5] - c[7], 0, 0, last[2]));
  };
  const run = (a: number, b: number, ta: [number, number], tb: [number, number]) => {
    const p = pts[a], q = pts[b], dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (b - a === 1) return emit([p[0], p[1], p[0] + (ta[0] * dist) / 3, p[1] + (ta[1] * dist) / 3, q[0] + (tb[0] * dist) / 3, q[1] + (tb[1] * dist) / 3, q[0], q[1]], q);
    let u: number[] = [0];
    for (let i = a + 1; i <= b; i++) u.push(u[u.length - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = u[u.length - 1];
    u = u.map((v) => v / total);
    let split = 0;
    for (let round = 0; round < 5; round++) {
      let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
      for (let i = 0; i < u.length; i++) {
        const t = u[i], v = 1 - t, b0 = v * v * v, b1 = 3 * t * v * v, b2 = 3 * t * t * v, b3 = t * t * t;
        const ax = ta[0] * b1, ay = ta[1] * b1, bx = tb[0] * b2, by = tb[1] * b2;
        c00 += ax * ax + ay * ay; c01 += ax * bx + ay * by; c11 += bx * bx + by * by;
        const dx = pts[a + i][0] - (p[0] * (b0 + b1) + q[0] * (b2 + b3)), dy = pts[a + i][1] - (p[1] * (b0 + b1) + q[1] * (b2 + b3));
        x0 += ax * dx + ay * dy; x1 += bx * dx + by * dy;
      }
      const det = c00 * c11 - c01 * c01;
      let l = det ? (x0 * c11 - x1 * c01) / det : 0, r = det ? (c00 * x1 - c01 * x0) / det : 0;
      if (l < dist * 0.02 || r < dist * 0.02) l = r = dist / 3;
      const c = [p[0], p[1], p[0] + ta[0] * l, p[1] + ta[1] * l, q[0] + tb[0] * r, q[1] + tb[1] * r, q[0], q[1]];
      let worst = 0;
      split = (a + b) >> 1;
      const next = u.slice();
      for (let i = 1; i < u.length - 1; i++) {
        const t = u[i], v = 1 - t;
        const f = (o: number) => v * v * v * c[o] + 3 * t * v * v * c[2 + o] + 3 * t * t * v * c[4 + o] + t * t * t * c[6 + o];
        const d1 = (o: number) => 3 * (v * v * (c[2 + o] - c[o]) + 2 * t * v * (c[4 + o] - c[2 + o]) + t * t * (c[6 + o] - c[4 + o]));
        const d2 = (o: number) => 6 * (v * (c[4 + o] - 2 * c[2 + o] + c[o]) + t * (c[6 + o] - 2 * c[4 + o] + c[2 + o]));
        const ex = f(0) - pts[a + i][0], ey = f(1) - pts[a + i][1], e = ex * ex + ey * ey;
        if (e > worst) { worst = e; split = a + i; }
        const g = d1(0), h = d1(1), den = g * g + h * h + ex * d2(0) + ey * d2(1);
        if (den) next[i] = Math.max(0, Math.min(1, t - (ex * g + ey * h) / den));
      }
      if (worst < error * error) return emit(c, q);
      if (worst > error * error * 16) break;
      u = next;
    }
    const s0 = look(split, -2), s1 = look(split, 2), mid = unit(s0[0] - s1[0], s0[1] - s1[1]);
    run(a, split, ta, mid);
    run(split, b, [-mid[0], -mid[1]], tb);
  };
  run(0, n - 1, t0, t1);
  return out;
}

/** Closest place on a path: which piece, how far along it, and the distance. */
export function nearest(subs: Sub[], x: number, y: number) {
  let best = { sub: 0, seg: 0, t: 0, d: Infinity };
  subs.forEach(({ k, closed }, sub) => {
    for (let i = 0; i < k.length - (closed ? 0 : 1); i++) {
      const a = k[i], b = k[(i + 1) % k.length];
      for (let j = 0; j <= 40; j++) {
        const p = onSeg(a, b, j / 40), d = Math.hypot(p.x - x, p.y - y);
        if (d < best.d) best = { sub, seg: i, t: j / 40, d };
      }
    }
  });
  return best;
}
export const onSeg = (a: Knot, b: Knot, t: number): V => {
  const q = 1 - t, c0 = q * q * q, c1 = 3 * q * q * t, c2 = 3 * q * t * t, c3 = t * t * t;
  return {
    x: c0 * a.x + c1 * (a.x + a.ox) + c2 * (b.x + b.ix) + c3 * b.x,
    y: c0 * a.y + c1 * (a.y + a.oy) + c2 * (b.y + b.iy) + c3 * b.y,
  };
};

/** Splits a piece in two at `t` without changing the shape. */
export function cut(sub: Sub, seg: number, t: number): Sub {
  const k = sub.k.map((n) => ({ ...n })), a = k[seg], b = k[(seg + 1) % k.length], mix = (p: number, q: number) => p + (q - p) * t;
  const p1 = [a.x + a.ox, a.y + a.oy], p2 = [b.x + b.ix, b.y + b.iy];
  const q0 = [mix(a.x, p1[0]), mix(a.y, p1[1])], q1 = [mix(p1[0], p2[0]), mix(p1[1], p2[1])], q2 = [mix(p2[0], b.x), mix(p2[1], b.y)];
  const r0 = [mix(q0[0], q1[0]), mix(q0[1], q1[1])], r1 = [mix(q1[0], q2[0]), mix(q1[1], q2[1])], m = [mix(r0[0], r1[0]), mix(r0[1], r1[1])];
  a.ox = q0[0] - a.x; a.oy = q0[1] - a.y;
  b.ix = q2[0] - b.x; b.iy = q2[1] - b.y;
  k.splice(seg + 1, 0, { x: m[0], y: m[1], ix: r0[0] - m[0], iy: r0[1] - m[1], ox: r1[0] - m[0], oy: r1[1] - m[1], w: mix(a.w, b.w) });
  return { closed: sub.closed, k };
}
