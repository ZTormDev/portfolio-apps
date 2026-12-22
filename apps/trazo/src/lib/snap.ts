// Alignment while moving: edges, centres and equal gaps with the other items.
import type { Box } from "./geo";

export type Guide = { axis: "x" | "y"; at: number; from: number; to: number } | { axis: "gap"; x0: number; y0: number; x1: number; y1: number; d: number };

export function snapBox(b: Box, others: Box[], reach: number, xs = true, ys = true) {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  let dx = 0, dy = 0, bx = reach, by = reach;
  for (const o of others) {
    if (xs) for (const t of [o.x0, (o.x0 + o.x1) / 2, o.x1]) for (const s of [b.x0, cx, b.x1]) if (Math.abs(t - s) < bx) { bx = Math.abs(t - s); dx = t - s; }
    if (ys) for (const t of [o.y0, (o.y0 + o.y1) / 2, o.y1]) for (const s of [b.y0, cy, b.y1]) if (Math.abs(t - s) < by) { by = Math.abs(t - s); dy = t - s; }
  }
  const guides: Guide[] = [];
  // Equal gaps, only when nothing closer was found.
  const gapsX = bx === reach && xs ? between(b, others, "x") : null, gapsY = by === reach && ys ? between(b, others, "y") : null;
  if (gapsX && Math.abs(gapsX.d) < reach) dx = gapsX.d;
  if (gapsY && Math.abs(gapsY.d) < reach) dy = gapsY.d;
  const n: Box = { x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy }, e = 0.01;
  if (gapsX && dx === gapsX.d) for (const [a, c] of gapsX.pairs(n)) guides.push({ axis: "gap", x0: a, x1: c, y0: (n.y0 + n.y1) / 2, y1: (n.y0 + n.y1) / 2, d: c - a });
  if (gapsY && dy === gapsY.d) for (const [a, c] of gapsY.pairs(n)) guides.push({ axis: "gap", y0: a, y1: c, x0: (n.x0 + n.x1) / 2, x1: (n.x0 + n.x1) / 2, d: c - a });
  const lines = (axis: "x" | "y") => {
    const seen = new Map<number, Guide & { axis: "x" | "y" }>();
    for (const o of others) {
      const [o0, o1, n0, n1, p0, p1, q0, q1] = axis === "x" ? [o.x0, o.x1, n.x0, n.x1, o.y0, o.y1, n.y0, n.y1] : [o.y0, o.y1, n.y0, n.y1, o.x0, o.x1, n.x0, n.x1];
      for (const t of [o0, (o0 + o1) / 2, o1]) for (const s of [n0, (n0 + n1) / 2, n1]) if (Math.abs(t - s) < e) {
        const key = Math.round(t * 10), g = seen.get(key) ?? { axis, at: t, from: q0, to: q1 };
        g.from = Math.min(g.from, p0); g.to = Math.max(g.to, p1);
        seen.set(key, g);
      }
    }
    guides.push(...seen.values());
  };
  if (xs && bx < reach) lines("x");
  if (ys && by < reach) lines("y");
  return { dx, dy, guides: guides.slice(0, 8) };
}

/** Finds the place that leaves the same gap on both sides. */
function between(b: Box, others: Box[], axis: "x" | "y") {
  const lo = axis === "x" ? "x0" : "y0", hi = axis === "x" ? "x1" : "y1", p = axis === "x" ? "y0" : "x0", q = axis === "x" ? "y1" : "x1";
  let left: Box | null = null, right: Box | null = null;
  for (const o of others) {
    if (o[p] > b[q] || o[q] < b[p]) continue;
    if (o[hi] <= b[lo] + 1 && (!left || o[hi] > left[hi])) left = o;
    if (o[lo] >= b[hi] - 1 && (!right || o[lo] < right[lo])) right = o;
  }
  if (!left || !right) return null;
  const l = left[hi], r = right[lo];
  return { d: (l + r - b[lo] - b[hi]) / 2, pairs: (n: Box): [number, number][] => [[l, n[lo]], [n[hi], r]] };
}
export function snapPoint(x: number, y: number, others: Box[], reach: number) {
  const s = snapBox({ x0: x, x1: x, y0: y, y1: y }, others, reach);
  return { x: x + s.dx, y: y + s.dy, guides: s.guides.filter((g) => g.axis !== "gap") };
}
