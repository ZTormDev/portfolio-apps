import { at, ID, mul, type Knot, type M, move, moveSubs, scale, type Sub } from "./geo";

export type Tip = "filete" | "gota" | "latigo" | "parejo";
export type Style = {
  /** Main paint, or null when only the outline is painted. */
  fill: string | null;
  /** Second paint: the first one blends into it. */
  fill2: string | null;
  line: string | null;
  /** Width of the stroke, or of the outline of a closed shape. */
  width: number;
  tip: Tip;
  /** How strong the painted highlight and shade are, 0–1. */
  light: number;
  shade: number;
  /** Length and colour of the shadow painted behind. */
  depth: number;
  cast: string;
};
/** Copies around a point: `n` turns, each one mirrored if `mirror`. */
export type Echo = { n: number; mirror: boolean; x: number; y: number; a: number };
export type Vine = { size: number; leaves: number; leaf: number; curl: number; branch: number; beads: number; both: boolean; seed: number };
export type Word = { text: string; font: string; size: number; space: number; arc: number; swell: number };
export type Shape =
  | { type: "rect"; w: number; h: number; r: number; corner: "round" | "scoop" | "cut" }
  | { type: "oval"; w: number; h: number }
  | { type: "star"; w: number; h: number; points: number; deep: number; soft: number }
  | { type: "flower"; w: number; h: number; petals: number; rows: number; seed: number }
  | { type: "band"; w: number; h: number; arc: number; tails: number };

export type Item = {
  id: string;
  name: string;
  style: Style;
  echo: Echo | null;
  group?: string;
  hidden?: boolean;
  locked?: boolean;
  /** Angle of the selection frame. */
  rot: number;
} & (
  | { kind: "path"; subs: Sub[] }
  | { kind: "vine"; subs: Sub[]; vine: Vine }
  | { kind: "word"; m: M; word: Word }
  | { kind: "shape"; m: M; shape: Shape }
);
export type Kind = Item["kind"];
export type Doc = { id: string; name: string; items: Item[]; light: number; at: number };

let count = 0;
export const newId = () => `${Date.now().toString(36)}${(count++).toString(36)}`;

export const baseStyle: Style = { fill: "#f4511e", fill2: "#ffd21f", line: null, width: 26, tip: "filete", light: 0.8, shade: 0.7, depth: 5, cast: "#000000" };
export const baseVine: Vine = { size: 22, leaves: 0.6, leaf: 1, curl: 1, branch: 0.4, beads: 0.6, both: false, seed: 4 };
export const baseWord: Word = { text: "", font: "londrina", size: 120, space: 0, arc: 0, swell: 0 };

/** Moves an item. Paths keep their nodes in place on the board; words and shapes keep a matrix. */
export function moveItem(item: Item, m: M, spin = 0): Item {
  const g = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), plain = Math.abs(g - 1) < 1e-6;
  const echo = item.echo && { ...item.echo, ...at(m, item.echo.x, item.echo.y), a: item.echo.a + spin };
  const style = plain ? item.style : { ...item.style, width: item.style.width * g, depth: item.style.depth * g };
  const base = { ...item, echo, style, rot: item.rot + spin };
  if (base.kind === "path") return { ...base, subs: moveSubs(m, base.subs) };
  if (base.kind === "vine") return { ...base, subs: moveSubs(m, base.subs), vine: plain ? base.vine : { ...base.vine, size: base.vine.size * g } };
  const next = mul(m, base.m);
  if (base.kind === "shape" && !plain) {
    // Boxes stretch by changing their size, so corners stay round.
    const sx = Math.hypot(next[0], next[1]), sy = Math.hypot(next[2], next[3]), square = Math.abs(next[0] * next[2] + next[1] * next[3]) < 1e-3 * sx * sy;
    if (square && sx > 1e-6 && sy > 1e-6) return { ...base, m: mul(next, scale(1 / sx, 1 / sy)), shape: { ...base.shape, w: base.shape.w * sx, h: base.shape.h * sy } };
  }
  return { ...base, m: next } as Item;
}
export const shiftItem = (item: Item, x: number, y: number) => moveItem(item, move(x, y));

/** The matrices of every copy of an item. */
export function copies(e: Echo | null): M[] {
  if (!e) return [ID];
  const out: M[] = [], n = Math.max(1, Math.round(e.n));
  const axis = e.a, c2 = Math.cos(2 * axis), s2 = Math.sin(2 * axis);
  const flip: M = [c2, s2, s2, -c2, e.x - c2 * e.x - s2 * e.y, e.y - s2 * e.x + c2 * e.y];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r: M = i ? [c, s, -s, c, e.x - c * e.x + s * e.y, e.y - s * e.x - c * e.y] : ID;
    out.push(r);
    if (e.mirror) out.push(mul(r, flip));
  }
  return out;
}
export const knotsOf = (item: Item): Knot[] => ("subs" in item ? item.subs.flatMap((s) => s.k) : []);

/** A repeatable random number source. */
export function dice(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
