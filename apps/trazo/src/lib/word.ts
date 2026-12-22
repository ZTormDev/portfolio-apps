// Letters: fonts turned into editable outlines, then bent like the lettering on a bus.
import type { Font } from "opentype.js";
import { cut, type Knot, knot, type Sub } from "./geo";
import type { Word } from "./model";

export const FONTS: [string, string][] = [
  ["londrina", "Londrina"], ["ranchers", "Ranchers"], ["bowlby", "Bowlby"], ["caprasimo", "Caprasimo"], ["sansita", "Sansita"],
  ["oleo", "Oleo Script"], ["grenze", "Grenze Gotisch"], ["limelight", "Limelight"], ["rye", "Rye"],
];
const ready = new Map<string, Font>(), asked = new Set<string>();
let version = 0;
export const fontsVersion = () => version;
export const giveFont = (name: string, font: Font) => { ready.set(name, font); version++; };
const waiting = new Set<() => void>();
export const onFont = (f: () => void) => { waiting.add(f); return () => { waiting.delete(f); }; };
export async function loadFont(name: string) {
  if (asked.has(name)) return;
  asked.add(name);
  try {
    const [{ parse }, data] = await Promise.all([import("opentype.js"), fetch(`/fonts/${name}.ttf`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })]);
    giveFont(name, parse(data));
    waiting.forEach((f) => f());
  } catch {
    asked.delete(name);
  }
}

/** Outlines of a word, centred on the origin with the baseline at 0. */
export function wordSubs(w: Word): Sub[] | null {
  const font = ready.get(w.font);
  if (!font) { void loadFont(w.font); return null; }
  const subs: Sub[] = [], rows = w.text.split("\n"), tall = w.size * 0.98;
  let widest = 1;
  rows.forEach((row, r) => {
    const glyphs = font.stringToGlyphs(row), k = w.size / font.unitsPerEm, from = subs.length;
    let x = 0;
    glyphs.forEach((g, i) => {
      if (i) x += font.getKerningValue(glyphs[i - 1], g) * k + w.space * w.size;
      let now: Knot[] = [];
      const y = r * tall;
      const shut = () => {
        const a = now[0], b = now[now.length - 1];
        if (now.length > 1 && Math.hypot(a.x - b.x, a.y - b.y) < 0.01) { a.ix = b.ix; a.iy = b.iy; now.pop(); }
        if (now.length > 1) subs.push({ k: now, closed: true });
        now = [];
      };
      for (const c of g.getPath(x, y, w.size).commands) {
        if (c.type === "Z") { shut(); continue; }
        if (c.type === "M") shut();
        const last = now[now.length - 1], n = knot(c.x, c.y, 0, 0, 0, 0);
        if (c.type === "L" && Math.hypot(c.x - last.x, c.y - last.y) < 0.01) continue;
        if (c.type === "C") { last.ox = c.x1 - last.x; last.oy = c.y1 - last.y; n.ix = c.x2 - c.x; n.iy = c.y2 - c.y; }
        if (c.type === "Q") { last.ox = ((c.x1 - last.x) * 2) / 3; last.oy = ((c.y1 - last.y) * 2) / 3; n.ix = ((c.x1 - c.x) * 2) / 3; n.iy = ((c.y1 - c.y) * 2) / 3; }
        now.push(n);
      }
      shut();
      x += g.advanceWidth * k;
    });
    widest = Math.max(widest, x);
    for (let i = from; i < subs.length; i++) for (const p of subs[i].k) p.x -= x / 2;
  });
  if (!w.arc && !w.swell) return subs;
  const angle = w.arc * Math.PI, R = angle ? widest / angle : 0, mid = -w.size * 0.33;
  const bend = (x: number, y: number): [number, number] => {
    const u = (x / widest) * 2;
    if (w.swell) y = mid + (y - mid) * (1 + w.swell * (w.swell > 0 ? 1 - u * u : -u * u) * 0.8);
    if (!R) return [x, y];
    const t = x / R;
    return [(R - y) * Math.sin(t), R - (R - y) * Math.cos(t)];
  };
  return subs.map((s) => warp(s, w.size * 0.22, bend));
}

function warp(sub: Sub, longest: number, f: (x: number, y: number) => [number, number]): Sub {
  let s: Sub = { closed: sub.closed, k: sub.k.map((k) => ({ ...k })) };
  for (let i = 0; i < s.k.length; i++) {
    const a = s.k[i], b = s.k[(i + 1) % s.k.length];
    if (!a.ox && !a.oy && !b.ix && !b.iy) { a.ox = (b.x - a.x) / 3; a.oy = (b.y - a.y) / 3; b.ix = -a.ox; b.iy = -a.oy; }
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > longest) s = cut(s, i, 1 / Math.ceil(l / longest));
  }
  return {
    closed: s.closed,
    k: s.k.map((k) => {
      const [x, y] = f(k.x, k.y), [ix, iy] = f(k.x + k.ix, k.y + k.iy), [ox, oy] = f(k.x + k.ox, k.y + k.oy);
      return { x, y, ix: ix - x, iy: iy - y, ox: ox - x, oy: oy - y, w: 1 };
    }),
  };
}
