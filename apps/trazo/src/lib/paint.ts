// From items to marks, and from marks to a canvas or an SVG.
import { dress, type Mark, part, tube } from "./brush";
import { addTo, at, type Box, emptyBox, Geo, inv, join, meets, moveSubs, mul, sample, subsGeo, turn } from "./geo";
import { copies, type Item } from "./model";
import { band, flower, plate, shapeSubs } from "./shapes";
import { vineMarks } from "./vine";
import { fontsVersion, wordSubs } from "./word";

export type Painted = { under: Mark[]; over: Mark[]; /** Everything, with shadows. */ box: Box; /** Only the first copy, without shadows. */ own: Box };
const memo = new WeakMap<Item, { light: number; fonts: number; done: Painted }>();
export const toward = (light: number) => [Math.cos(light), Math.sin(light)] as const;

export function painted(item: Item, light: number): Painted {
  const hit = memo.get(item);
  if (hit && hit.light === light && (item.kind !== "word" || hit.fonts === fontsVersion())) return hit.done;
  const done = marksOf(item, light, 1);
  memo.set(item, { light, fonts: fontsVersion(), done });
  return done;
}

/** Marks of an item painted up to `q` (0–1). */
export function marksOf(item: Item, light: number, q: number): Painted {
  const L = toward(light), under: Mark[] = [], over: Mark[] = [], { style } = item;
  let own = emptyBox();
  copies(item.echo).forEach((m, copy) => {
    const u0 = under.length, o0 = over.length;
    let wipe = false;
    if (item.kind === "vine") vineMarks(copy ? moveSubs(m, item.subs) : item.subs, item.vine, style, L, q, under, over);
    else if (item.kind === "path") {
      const subs = copy ? moveSubs(m, item.subs) : item.subs, shut = subs.some((s) => s.closed);
      if (shut && style.fill) {
        const S = subsGeo(subs), b = S.box();
        plate(S, style, L, Math.max(1, Math.min(9, Math.min(b.x1 - b.x0, b.y1 - b.y0) * 0.035)), under, over);
        wipe = true;
      } else for (const s of subs) {
        const line = dress(sample(s), style.width, s.closed ? "parejo" : style.tip);
        tube(q < 1 ? part(line, q) : line, { c: (shut ? style.line : style.fill) ?? style.line ?? "#ffffff", c2: shut ? null : style.fill2, light: style.light, shade: style.shade, depth: style.depth, cast: style.cast }, L, under, over);
      }
    } else if (item.kind === "word") {
      const subs = wordSubs(item.word), M = mul(m, item.m);
      if (subs) plate(subsGeo(moveSubs(M, subs)), style, L, item.word.size * Math.hypot(M[0], M[1]) * 0.021, under, over);
      wipe = true;
    } else {
      const M = mul(m, item.m), { shape } = item, step = Math.max(1, Math.min(9, Math.min(shape.w, shape.h) * 0.035));
      if (shape.type === "flower") flower(shape, M, style, L, q, under, over);
      else if (shape.type === "band") { band(shape, M, style, L, step, under, over); wipe = true; }
      else if (style.fill) { plate(subsGeo(moveSubs(M, shapeSubs(shape))), style, L, step, under, over); wipe = true; }
      else for (const s of moveSubs(M, shapeSubs(shape))) {
        const line = dress(sample({ closed: false, k: [...s.k, { ...s.k[0], w: 1 }] }), style.width, "parejo");
        tube(q < 1 ? part(line, q) : line, { c: style.line ?? "#ffffff", c2: null, light: style.light, shade: style.shade, depth: style.depth, cast: style.cast }, L, under, over);
      }
    }
    if (!copy) for (let i = o0; i < over.length; i++) if (over[i].h >= 0.8) own = join(own, over[i].g.box());
    if (wipe && q < 1) {
      let b = emptyBox();
      for (const k of [...under.slice(u0), ...over.slice(o0)]) if (!k.odd) b = join(b, k.g.box());
      const mask = brushWipe(b, q);
      for (const k of [...under.slice(u0), ...over.slice(o0)]) k.clip = [mask, ...(k.clip ?? [])];
    }
  });
  let box = own;
  for (const k of [...under, ...over]) if (!k.odd) { const b = k.g.box(), w = (k.w ?? 0) / 2; box = join(box, { x0: b.x0 - w, y0: b.y0 - w, x1: b.x1 + w, y1: b.y1 + w }); }
  return { under, over, box, own };
}

/** A zigzag of wide strokes that uncovers an area little by little. */
function brushWipe(b: Box, q: number) {
  const g = new Geo(), w = b.x1 - b.x0, h = b.y1 - b.y0, rows = Math.max(2, Math.min(7, Math.round(h / 60))), step = h / rows, done = q * rows;
  for (let i = 0; i < Math.ceil(done); i++) {
    const p = Math.min(1, done - i) * 1.12, y0 = b.y0 + step * i - 3, y1 = y0 + step + 6, right = i % 2 === 0;
    const x = right ? b.x0 + w * p : b.x1 - w * p, from = right ? b.x0 - 9 : b.x1 + 9, k = right ? 1 : -1;
    g.move(from, y0).line(x, y0 + step * 0.1).line(x - k * step * 0.18, y0 + step * 0.32).line(x + k * step * 0.12, y0 + step * 0.5).line(x - k * step * 0.1, y0 + step * 0.74).line(x - k * step * 0.3, y1).line(from, y1).close();
  }
  return g;
}

/* ---- Canvas ---- */
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
function colour(ctx: Ctx, k: Mark): string | CanvasGradient {
  if (!k.to) return k.c;
  const { x0, y0, x1, y1, c, r } = k.to, far = Math.hypot(x1 - x0, y1 - y0) || 1, g = r ? ctx.createRadialGradient(x0, y0, far * r, x0, y0, far) : ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, k.c);
  g.addColorStop(1, c);
  return g;
}
/** Draws marks. `depth` receives the thickness of the paint, for the enamel. */
export function drawMarks(ctx: Ctx, marks: Mark[], depth?: Ctx | null) {
  for (const k of marks) {
    const rule = k.odd ? "evenodd" : "nonzero";
    for (const c of depth ? [ctx, depth] : [ctx]) {
      const thick = c === depth;
      if (thick && !k.h && !k.w) continue;
      if (k.clip) { c.save(); for (const g of k.clip) c.clip(g.path); }
      if (!thick) c.globalAlpha = k.a ?? 1;
      if (thick && k.coat) {
        c.globalCompositeOperation = "source-over"; c.globalAlpha = k.coat;
        c.strokeStyle = c.fillStyle = "#000";
        if (k.w) { c.lineWidth = k.w; c.stroke(k.g.path); }
        if (!k.w || k.both) c.fill(k.g.path, rule);
        c.globalCompositeOperation = "lighter"; c.globalAlpha = 1;
      }
      const v = Math.round(k.h * 22), paint = thick ? `rgb(${v},${v},${v})` : colour(c, k);
      if (k.w) { c.lineWidth = k.w; c.lineJoin = "round"; c.lineCap = "round"; c.strokeStyle = paint; c.stroke(k.g.path); }
      if (!k.w || k.both) { c.fillStyle = paint; c.fill(k.g.path, rule); }
      if (thick && k.hair) { c.lineWidth = k.hairW ?? 1; c.strokeStyle = (k.coat ?? 0) > 0.8 ? "rgb(3,3,3)" : "rgb(6,6,6)"; c.stroke(k.hair.path); }
      if (k.clip) c.restore();
    }
  }
  ctx.globalAlpha = 1;
}
export function drawItems(ctx: Ctx, items: Item[], light: number, see: Box | null, depth?: Ctx | null) {
  for (const item of items) {
    if (item.hidden) continue;
    const p = painted(item, light);
    if (see && !meets(p.box, see)) continue;
    drawMarks(ctx, p.under, depth);
    drawMarks(ctx, p.over, depth);
  }
}
export const boundsOf = (items: Item[], light: number) => items.reduce((b, i) => (i.hidden ? b : join(b, painted(i, light).box)), emptyBox());

/** Frame of an item, measured in its own rotation. */
export function frameOf(item: Item, light: number): { box: Box; rot: number } {
  const p = painted(item, light);
  if (!item.rot) return { box: p.own, rot: 0 };
  const b = emptyBox(), back = turn(-item.rot);
  const only = copies(item.echo).length;
  const list = p.over.filter((k) => k.h >= 0.8), own = only > 1 ? list.slice(0, Math.ceil(list.length / only)) : list;
  for (const k of own) k.g.each((kind, i) => { const len = kind === 4 ? 0 : kind === 3 ? 6 : kind === 2 ? 4 : 2; for (let j = 0; j < len; j += 2) { const q = at(back, k.g.d[i + j], k.g.d[i + j + 1]); addTo(b, q.x, q.y); } });
  return { box: b, rot: item.rot };
}
export const intoFrame = (rot: number) => inv(turn(rot));

/* ---- SVG ---- */
export function toSvg(items: Item[], light: number, name: string) {
  const b = boundsOf(items, light), defs: string[] = [], body: string[] = [], n = (v: number) => String(Math.round(v * 10) / 10);
  const clips = new Map<Geo, string>();
  const clipId = (g: Geo) => {
    let id = clips.get(g);
    if (!id) { id = `c${clips.size}`; clips.set(g, id); defs.push(`<clipPath id="${id}"><path d="${g.svg()}"/></clipPath>`); }
    return id;
  };
  let shades = 0;
  const one = (k: Mark) => {
    let c = k.c;
    if (k.to) {
      const id = `g${shades++}`, t = k.to, stops = `<stop stop-color="${k.c}"/><stop offset="1" stop-color="${t.c}"/>`;
      defs.push(t.r ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n(t.x0)}" cy="${n(t.y0)}" r="${n(Math.hypot(t.x1 - t.x0, t.y1 - t.y0))}" fr="${n(Math.hypot(t.x1 - t.x0, t.y1 - t.y0) * t.r)}">${stops}</radialGradient>` : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(t.x0)}" y1="${n(t.y0)}" x2="${n(t.x1)}" y2="${n(t.y1)}">${stops}</linearGradient>`);
      c = `url(#${id})`;
    }
    const line = k.w ? ` stroke="${c}" stroke-width="${n(k.w)}" stroke-linejoin="round" stroke-linecap="round"` : "", full = !k.w || k.both ? c : "none";
    let out = `<path d="${k.g.svg()}" fill="${full}"${line}${k.a !== undefined && k.a < 1 ? ` opacity="${Math.round(k.a * 100) / 100}"` : ""}${k.odd ? ' fill-rule="evenodd"' : ""}/>`;
    for (const g of k.clip ?? []) out = `<g clip-path="url(#${clipId(g)})">${out}</g>`;
    return out;
  };
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  for (const item of items) {
    if (item.hidden) continue;
    const p = painted(item, light);
    body.push(`<g><title>${esc(item.name)}</title>${[...p.under, ...p.over].map(one).join("")}</g>`);
  }
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(b.x0)} ${n(b.y0)} ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}"><title>${esc(name)}</title><defs>${defs.join("")}</defs>${body.join("")}</svg>`;
}
