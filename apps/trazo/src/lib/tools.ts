// Everything the pointer and the keyboard do on the sheet.
import { outlineOf, toPath } from "./convert";
import { at, type Box, cut, fit, type Knot, knot, meets, move, mul, nearest, scale, turn } from "./geo";
import { baseStyle, type Item, moveItem, newId, type Shape } from "./model";
import { frameOf, painted } from "./paint";
import { poke, scene } from "./scene";
import { snapBox, snapPoint } from "./snap";
import * as store from "./store";
import { type Tool, useSign } from "./store";

const { getState: get, setState: set } = useSign;
type Pt = { x: number; y: number };
export type Handle = { kind: "size"; hx: -1 | 0 | 1; hy: -1 | 0 | 1 } | { kind: "spin" };

/* ---- Finding things ---- */
let probe: CanvasRenderingContext2D | null = null;
export function hit(p: Pt, items = get().doc.items): Item | null {
  probe ??= document.createElement("canvas").getContext("2d")!;
  const { doc, view } = get(), slack = 5 / view.z;
  for (let n = items.length - 1; n >= 0; n--) {
    const i = items[n];
    if (i.hidden || i.locked) continue;
    const { box, over } = painted(i, doc.light);
    if (p.x < box.x0 - slack || p.x > box.x1 + slack || p.y < box.y0 - slack || p.y > box.y1 + slack) continue;
    probe.lineWidth = slack * 2;
    for (const k of over) if (k.h >= 0.8 && (probe.isPointInPath(k.g.path, p.x, p.y) || probe.isPointInStroke(k.g.path, p.x, p.y))) return i;
  }
  return null;
}
export function frame(): { box: Box; rot: number } | null {
  const list = store.pickedItems();
  if (!list.length) return null;
  const { light } = get().doc;
  return list.length === 1 ? frameOf(list[0], light) : { box: store.boxOf(list, light), rot: 0 };
}
export const handles: [-1 | 0 | 1, -1 | 0 | 1][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
export const handleAt = (f: { box: Box; rot: number }, hx: number, hy: number) => at(turn(f.rot), hx < 0 ? f.box.x0 : hx > 0 ? f.box.x1 : (f.box.x0 + f.box.x1) / 2, hy < 0 ? f.box.y0 : hy > 0 ? f.box.y1 : (f.box.y0 + f.box.y1) / 2);
/** The round handle that turns the selection sits above the frame. */
export function spinAt(f: { box: Box; rot: number }, z: number) {
  return at(turn(f.rot), (f.box.x0 + f.box.x1) / 2, f.box.y0 - 26 / z);
}
function handleHit(p: Pt, touch: boolean): Handle | null {
  const f = frame(), { z } = get().view, reach = (touch ? 20 : 9) / z;
  if (!f) return null;
  const s = spinAt(f, z);
  if (Math.hypot(s.x - p.x, s.y - p.y) < reach) return { kind: "spin" };
  const small = Math.min(f.box.x1 - f.box.x0, f.box.y1 - f.box.y0) * z < 40;
  for (const [hx, hy] of handles) {
    if (small && (!hx || !hy)) continue;
    const q = handleAt(f, hx, hy);
    if (Math.hypot(q.x - p.x, q.y - p.y) < reach) return { kind: "size", hx, hy };
  }
  return null;
}
/** The item whose points are being edited. */
export const nodeItem = () => {
  const s = get(), i = s.tool === "nodes" && s.picked.length === 1 ? s.doc.items.find((x) => x.id === s.picked[0]) : null;
  return i && "subs" in i ? i : null;
};
export const widthAt = (i: Item, k: Knot) => {
  const l = Math.hypot(k.ox || k.ix, k.oy || k.iy) || 1, sx = k.ox || k.oy ? 1 : -1, tx = ((k.ox || k.ix) / l) * sx, ty = ((k.oy || k.iy) / l) * sx, r = (i.style.width * k.w) / 2 + 9 / get().view.z;
  return { x: k.x - ty * r, y: k.y + tx * r, nx: -ty, ny: tx };
};

/* ---- Pointer ---- */
type Drag = (p: Pt, e: PointerEvent) => void;
export function attach(el: HTMLElement) {
  const down = new Map<number, Pt>();
  let drag: Drag | null = null, finish: ((moved: boolean) => void) | null = null, moved = false, from: Pt = { x: 0, y: 0 }, space = false, pinch: { d: number; x: number; y: number } | null = null;

  const local = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = (p: Pt) => { const { view: v } = get(); return { x: p.x / v.z + v.x, y: p.y / v.z + v.y }; };
  const others = (skip: Set<string>) => { const { doc, snap } = get(); return snap ? doc.items.filter((i) => !i.hidden && !skip.has(i.id)).slice(-60).map((i) => painted(i, doc.light).own).filter((b) => Number.isFinite(b.x0)) : []; };
  const start = (d: Drag, end?: (moved: boolean) => void) => { drag = d; finish = end ?? null; scene.busy = true; };
  const stop = (commit: boolean) => {
    const f = finish;
    drag = null; finish = null;
    if (commit) f?.(moved);
    scene.guides = []; scene.marquee = null; scene.busy = false;
    poke();
  };

  const pan = (p0: Pt) => {
    const v = get().view;
    start((_, e) => { const p = local(e); set({ view: { ...v, x: v.x - (p.x - p0.x) / v.z, y: v.y - (p.y - p0.y) / v.z } }); });
  };

  function carry(p0: Pt) {
    const { doc } = get(), ids = new Set(get().picked), base = doc.items, b = store.boxOf(store.pickedItems(), doc.light), near = others(ids);
    store.grab();
    start((p, e) => {
      let dx = p.x - p0.x, dy = p.y - p0.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const s = near.length && !e.ctrlKey ? snapBox({ x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy }, near, 6 / get().view.z, !(e.shiftKey && !dx), !(e.shiftKey && !dy)) : { dx: 0, dy: 0, guides: [] };
      scene.guides = s.guides;
      const m = move(dx + s.dx, dy + s.dy);
      store.change(() => base.map((i) => (ids.has(i.id) ? moveItem(i, m) : i)));
    }, () => store.release());
  }
  function resize(h: Handle & { kind: "size" }) {
    const f = frame()!, base = get().doc.items, ids = new Set(get().picked), a = at(turn(-f.rot), handleAt(f, -h.hx, -h.hy).x, handleAt(f, -h.hx, -h.hy).y), g = at(turn(-f.rot), handleAt(f, h.hx, h.hy).x, handleAt(f, h.hx, h.hy).y);
    const near = f.rot ? [] : others(ids);
    store.grab();
    start((p, e) => {
      if (near.length && !e.ctrlKey) { const s = snapPoint(p.x, p.y, near, 6 / get().view.z); scene.guides = s.guides.filter((q) => (q.axis === "x" ? h.hx : h.hy)); if (h.hx) p = { ...p, x: s.x }; if (h.hy) p = { ...p, y: s.y }; }
      const q = at(turn(-f.rot), p.x, p.y), c = e.altKey ? { x: (a.x + g.x) / 2, y: (a.y + g.y) / 2 } : a;
      let sx = h.hx ? (q.x - c.x) / (g.x - c.x || 1e-6) : 1, sy = h.hy ? (q.y - c.y) / (g.y - c.y || 1e-6) : 1;
      if (h.hx && h.hy && !e.shiftKey) sx = sy = Math.max(sx, sy);
      const lim = (v: number) => (Math.abs(v) < 0.02 ? 0.02 : Math.max(0.02, v));
      const m = mul(turn(f.rot), mul(scale(lim(sx), lim(sy), c.x, c.y), turn(-f.rot)));
      store.change(() => base.map((i) => (ids.has(i.id) ? moveItem(i, m) : i)));
    }, () => store.release());
  }
  function spin() {
    const f = frame()!, base = get().doc.items, ids = new Set(get().picked), c = handleAt(f, 0, 0);
    store.grab();
    start((p, e) => {
      let a = Math.atan2(p.y - c.y, p.x - c.x) + Math.PI / 2 - f.rot;
      const full = a + f.rot, step = Math.PI / 12, near = Math.round(full / (Math.PI / 4)) * (Math.PI / 4);
      if (e.shiftKey) a = Math.round(full / step) * step - f.rot;
      else if (Math.abs(full - near) < 0.035) a = near - f.rot;
      store.change(() => base.map((i) => (ids.has(i.id) ? moveItem(i, turn(a, c.x, c.y), a) : i)));
    }, () => store.release());
  }

  function choose(p: Pt, e: PointerEvent) {
    const h = handleHit(p, e.pointerType === "touch");
    if (h) return h.kind === "spin" ? spin() : resize(h);
    const i = hit(p), { picked } = get();
    if (i) {
      const fam = store.family(i.id);
      if (e.shiftKey) { store.pick(picked.includes(i.id) ? picked.filter((x) => !fam.includes(x)) : [...picked, ...fam]); return; }
      if (!picked.includes(i.id)) store.pick(fam);
      if (e.altKey) store.twin();
      return carry(p);
    }
    const f = frame();
    if (f && !e.shiftKey && picked.length) {
      const q = at(turn(-f.rot), p.x, p.y);
      // Inside the frame, empty places also drag what is selected.
      if (picked.length > 1 && q.x > f.box.x0 && q.x < f.box.x1 && q.y > f.box.y0 && q.y < f.box.y1) { const one = p; carry(one); finish = (m) => { store.release(); if (!m) store.pick([]); }; return; }
    }
    if (!e.shiftKey) store.pick([]);
    if (e.pointerType === "touch") return pan(local(e));
    start((q) => {
      const b = { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), y0: Math.min(p.y, q.y), y1: Math.max(p.y, q.y) }, { doc } = get();
      scene.marquee = b;
      const ids = doc.items.filter((x) => !x.hidden && !x.locked && meets(painted(x, doc.light).own, b)).map((x) => x.id);
      set({ picked: [...new Set([...(e.shiftKey ? picked : []), ...ids])] });
    });
  }

  function points(p: Pt, e: PointerEvent) {
    const reach = (e.pointerType === "touch" ? 20 : 8) / get().view.z, item = nodeItem();
    const put = (f: (k: Knot) => Knot, sub: number, i: number) => store.change((l) => l.map((x) => (x.id === item!.id && "subs" in x ? { ...x, subs: x.subs.map((s, a) => (a === sub ? { ...s, k: s.k.map((k, b) => (b === i ? f(k) : k)) } : s)) } : x)));
    if (item) {
      const n = scene.node, k = n && item.subs[n.sub]?.k[n.i];
      if (n && k) {
        const w = widthAt(item, k);
        if (item.kind === "path" && !item.subs[n.sub].closed && Math.hypot(w.x - p.x, w.y - p.y) < reach) {
          store.grab();
          return start((q) => put((o) => ({ ...o, w: Math.max(0.05, Math.min(6, (((q.x - k.x) * w.nx + (q.y - k.y) * w.ny - 9 / get().view.z) * 2) / item.style.width)) }), n.sub, n.i), () => store.release());
        }
        for (const side of ["o", "i"] as const) {
          const hx = side === "o" ? k.ox : k.ix, hy = side === "o" ? k.oy : k.iy;
          if (!hx && !hy) continue;
          if (Math.hypot(k.x + hx - p.x, k.y + hy - p.y) < reach) {
            const even = Math.abs(k.ox * k.iy - k.oy * k.ix) < 0.02 * Math.hypot(k.ox, k.oy) * Math.hypot(k.ix, k.iy) && k.ox * k.ix + k.oy * k.iy < 0;
            store.grab();
            return start((q, ev) => put((o) => {
              const x = q.x - o.x, y = q.y - o.y, l = Math.hypot(x, y) || 1, far = side === "o" ? Math.hypot(k.ix, k.iy) : Math.hypot(k.ox, k.oy), keep = even && !ev.altKey;
              const back = keep ? { x: (-x / l) * far, y: (-y / l) * far } : null;
              return side === "o" ? { ...o, ox: x, oy: y, ...(back && { ix: back.x, iy: back.y }) } : { ...o, ix: x, iy: y, ...(back && { ox: back.x, oy: back.y }) };
            }, n.sub, n.i), () => store.release());
          }
        }
      }
      for (let sub = 0; sub < item.subs.length; sub++) for (let i = 0; i < item.subs[sub].k.length; i++) {
        const o = item.subs[sub].k[i];
        if (Math.hypot(o.x - p.x, o.y - p.y) > reach) continue;
        scene.node = { sub, i };
        const near = others(new Set([item.id]));
        store.grab();
        return start((q, ev) => {
          const s = ev.ctrlKey ? { ...q, guides: [] } : snapPoint(q.x, q.y, near, 6 / get().view.z);
          scene.guides = s.guides;
          put((x) => ({ ...x, x: s.x, y: s.y }), sub, i);
        }, () => store.release());
      }
    }
    const i = hit(p);
    scene.node = null;
    if (!i) return store.pick([]);
    if (i.id !== item?.id) edges(i);
    else carry(p);
  }
  /** Opens the points of an item, turning letters and shapes into paths. */
  function edges(i: Item) {
    const { es } = get();
    scene.node = null;
    if (!("subs" in i)) {
      const p = toPath(i);
      if (!p) { store.pick([i.id]); store.say(es ? "Esta forma no tiene puntos que editar" : "This shape has no points to edit"); return; }
      store.change((l) => l.map((x) => (x.id === i.id ? p : x)));
      store.say(es ? "Convertido en trazo editable" : "Turned into an editable path");
    }
    store.pick([i.id]);
    set({ tool: "nodes" });
  }

  function freehand(p: Pt, e: PointerEvent, vine: boolean) {
    const { es, view } = get(), pts: [number, number, number][] = [[p.x, p.y, 1]], s = { ...p };
    const base = store.starter(vine ? (es ? "Voluta" : "Scroll") : es ? "Trazo" : "Stroke"), hold = vine ? 0.3 : 0.45;
    let w = 1;
    const make = (): Item | null => {
      const last = pts[pts.length - 1];
      const k = fit([...pts, [last[0], last[1], last[2]]], (vine ? 5 : 1.6) / view.z);
      if (k.length < 2) return null;
      const sub = [{ closed: false, k }];
      return vine ? { ...base, kind: "vine", subs: sub, vine: { ...get().vine, seed: get().vine.seed } } : { ...base, kind: "path", subs: sub };
    };
    start((q, ev) => {
      const list = ev.getCoalescedEvents?.() ?? [ev];
      for (const c of list.length ? list : [ev]) {
        const t = world(local(c));
        s.x += (t.x - s.x) * hold; s.y += (t.y - s.y) * hold;
        if (ev.pointerType === "pen") w += (0.3 + c.pressure * 1.4 - w) * 0.3;
        const last = pts[pts.length - 1];
        if (Math.hypot(s.x - last[0], s.y - last[1]) > 2 / view.z) pts.push([s.x, s.y, w]);
      }
      scene.draft = make();
    }, () => {
      const i = scene.draft;
      scene.draft = null;
      if (i) { store.add(i, false); if (vine) set((o) => ({ vine: { ...o.vine, seed: o.vine.seed + 1 } })); }
    });
  }

  function form(p: Pt) {
    const { es, shape, style, view } = get();
    const names = { rect: es ? "Tabla" : "Board", oval: es ? "Óvalo" : "Oval", star: es ? "Estrella" : "Star", flower: es ? "Flor" : "Flower", band: es ? "Cinta" : "Ribbon" };
    const near = others(new Set()), s0 = snapPoint(p.x, p.y, near, 6 / view.z), a = { x: s0.x, y: s0.y }, seed = Math.floor(Math.random() * 99);
    const make = (cx: number, cy: number, w: number, h: number): Item => {
      const f: Shape = shape === "rect" ? { type: "rect", w, h, r: Math.min(w, h) * 0.12, corner: "scoop" } : shape === "oval" ? { type: "oval", w, h } : shape === "star" ? { type: "star", w, h, points: 5, deep: 0.5, soft: 0 } : shape === "flower" ? { type: "flower", w, h, petals: 6, rows: 3, seed } : { type: "band", w, h, arc: 0.1, tails: 1 };
      const line = shape === "flower" ? (style.line ?? "#ffd21f") : style.line;
      return { ...store.starter(names[shape]), kind: "shape", m: move(cx, cy), shape: f, style: { ...style, line, width: line && style.fill ? Math.min(style.width, 8) : style.width } };
    };
    start((q, e) => {
      const s = snapPoint(q.x, q.y, near, 6 / view.z);
      scene.guides = s.guides;
      let dx = s.x - a.x, dy = s.y - a.y;
      if (shape === "flower" ? !e.shiftKey : e.shiftKey) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
      if (Math.abs(dx) * view.z < 4 || Math.abs(dy) * view.z < 4) { scene.draft = null; return; }
      scene.draft = e.altKey ? make(a.x, a.y, Math.abs(dx) * 2, Math.abs(dy) * 2) : make(a.x + dx / 2, a.y + dy / 2, Math.abs(dx), Math.abs(dy));
    }, () => {
      const size = 180 / view.z, i = scene.draft ?? (shape === "band" ? make(a.x, a.y, size * 2.4, size * 0.36) : make(a.x, a.y, size, size));
      scene.draft = null;
      store.add(i);
      set({ tool: "pick" });
    });
  }

  function letters(p: Pt) {
    const { es, word, style } = get(), i = hit(p);
    if (i?.kind === "word") { store.pick([i.id]); set({ editing: i.id }); return; }
    const text = es ? "Letras" : "Letters";
    store.add({ ...store.starter(text), echo: null, kind: "word", m: move(p.x, p.y), word: { ...word, text }, style: { ...style, fill: style.fill ?? baseStyle.fill, width: style.line ? Math.min(style.width, 8) : style.width } });
    set({ tool: "pick", editing: get().picked[0] });
  }

  function pen(p: Pt) {
    const { view } = get(), s = snapPoint(p.x, p.y, others(new Set()), 6 / view.z);
    const now = scene.pen ?? { k: [], closed: false, hover: null }, first = now.k[0];
    scene.pen = now;
    if (now.k.length > 2 && Math.hypot(first.x - p.x, first.y - p.y) < 10 / view.z) {
      now.closed = true;
      return start((q) => { const x = q.x - first.x, y = q.y - first.y; if (Math.hypot(x, y) * view.z > 3) { first.ox = x; first.oy = y; first.ix = -x; first.iy = -y; } sketch(); }, () => endPen());
    }
    const k = knot(s.x, s.y, 0, 0, 0, 0);
    now.k.push(k);
    sketch();
    start((q) => { const x = q.x - k.x, y = q.y - k.y; if (Math.hypot(x, y) * view.z > 3) { k.ox = x; k.oy = y; k.ix = -x; k.iy = -y; } sketch(); });
  }

  function drop(p: Pt) {
    const i = hit(p);
    if (!i) return;
    set({ style: i.style });
    if (get().picked.length) store.edit((o) => ({ ...o, style: { ...i.style, width: o.kind === "path" ? i.style.width : o.style.width } }));
    store.say(get().es ? `Pintura de «${i.name}»` : `Paint from “${i.name}”`);
  }

  const axisHit = (p: Pt) => { const { echo, view } = get(); return echo.mode !== "none" && Math.hypot(echo.x - p.x, echo.y - p.y) < 13 / view.z; };

  const onDown = (e: PointerEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest("[data-ui]")) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (get().editing) set({ editing: null });
    if (get().replay) set({ replay: 0 });
    try { el.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    const q = local(e), p = world(q);
    down.set(e.pointerId, q);
    if (down.size === 2) {
      scene.draft = null;
      if (scene.pen && drag) scene.pen.k.pop();
      if (drag) { store.abandon(); stop(false); }
      const [a, b] = [...down.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    if (down.size > 2) return;
    moved = false; from = q;
    const { tool } = get();
    if (e.button === 1 || space || tool === "hand") { e.preventDefault(); return pan(q); }
    if (e.button) return;
    if (axisHit(p)) { const ids = new Set(get().picked); store.grab(); return start((t) => { const s = snapPoint(t.x, t.y, others(ids), 6 / get().view.z); scene.guides = s.guides; store.setEcho({ x: s.x, y: s.y }); }, () => store.release()); }
    if (tool === "pick") choose(p, e);
    else if (tool === "nodes") points(p, e);
    else if (tool === "brush" || tool === "vine") freehand(p, e, tool === "vine");
    else if (tool === "shape") form(p);
    else if (tool === "word") letters(p);
    else if (tool === "pen") pen(p);
    else if (tool === "drop") drop(p);
    poke();
  };
  const onMove = (e: PointerEvent) => {
    const q = local(e), p = world(q), { size, tool } = get();
    if (e.pointerType !== "touch") { scene.eye = [(q.x / size.w) * 2 - 1, (q.y / size.h) * 2 - 1]; }
    if (down.has(e.pointerId)) down.set(e.pointerId, q);
    if (pinch && down.size === 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, { view } = get();
      set({ view: { ...view, x: view.x - (x - pinch.x) / view.z, y: view.y - (y - pinch.y) / view.z } });
      store.zoomAt(x, y, (view.z * d) / (pinch.d || 1));
      pinch = { d, x, y };
      return poke();
    }
    if (drag) {
      if (!moved && Math.hypot(q.x - from.x, q.y - from.y) < 3) return;
      moved = true;
      drag(p, e);
      return poke();
    }
    if (scene.pen) { const s = snapPoint(p.x, p.y, others(new Set()), 6 / get().view.z); scene.pen.hover = s; scene.guides = s.guides; sketch(); }
    const h = tool === "pick" ? handleHit(p, false) : null, i = tool === "pick" || tool === "nodes" || tool === "drop" ? hit(p) : null;
    scene.hover = i?.id ?? null;
    el.style.cursor = space || tool === "hand" ? "grab" : axisHit(p) ? "move" : h ? (h.kind === "spin" ? "grab" : arrow(h, frame()!.rot)) : tool === "pick" ? (i ? "move" : "default") : tool === "nodes" ? "default" : tool === "word" ? "text" : "crosshair";
    poke();
  };
  const onUp = (e: PointerEvent) => {
    down.delete(e.pointerId);
    if (pinch) { if (!down.size) pinch = null; return; }
    if (drag) stop(true);
  };
  const onCancel = (e: PointerEvent) => {
    down.delete(e.pointerId);
    if (!down.size) pinch = null;
    scene.draft = null;
    if (drag) { store.abandon(); stop(false); }
  };
  const onDouble = (e: MouseEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest("[data-ui]")) return;
    const p = world(local(e)), { tool } = get();
    if (tool === "pen") { if (scene.pen) { scene.pen.k.pop(); endPen(); } return; }
    const i = hit(p);
    if (tool === "nodes") {
      const item = nodeItem();
      if (!item) return;
      const z = get().view.z, n = nearest(item.subs, p.x, p.y);
      const near = item.subs.flatMap((s, sub) => s.k.map((k, j) => ({ sub, i: j, d: Math.hypot(k.x - p.x, k.y - p.y) }))).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 9 / z) return soften(item, near.sub, near.i);
      if (n.d > Math.max(12 / z, item.style.width)) return;
      store.change((l) => l.map((x) => (x.id === item.id && "subs" in x ? { ...x, subs: x.subs.map((s, a) => (a === n.sub ? cut(s, n.seg, n.t) : s)) } : x)));
      scene.node = { sub: n.sub, i: n.seg + 1 };
      return poke();
    }
    if (tool !== "pick" || !i) return;
    const { picked } = get();
    if (i.group && picked.length > 1) return store.pick([i.id]);
    if (i.kind === "word") { store.pick([i.id]); set({ editing: i.id }); }
    else if (outlineOf(i) || i.kind === "vine") edges(i);
  };
  const onWheel = (e: WheelEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest("[data-ui]")) return;
    e.preventDefault();
    const q = local(e), { view } = get(), wheel = e.deltaMode === 1 || (!e.deltaX && Math.abs(e.deltaY) >= 90 && Number.isInteger(e.deltaY));
    if (e.ctrlKey || e.metaKey || (wheel && !e.shiftKey)) store.zoomAt(q.x, q.y, view.z * Math.exp(-Math.max(-240, Math.min(240, e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY)) * (wheel ? 0.0016 : 0.01)));
    else set({ view: { ...view, x: view.x + (e.shiftKey ? e.deltaY : e.deltaX) / view.z, y: view.y + (e.shiftKey ? 0 : e.deltaY) / view.z } });
    poke();
  };

  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest?.("input:not([type=range]), textarea, select, [data-keys]")) return;
    if (e.code === "Space") { if (e.type === "keydown" && !(t instanceof HTMLButtonElement)) { space = true; el.style.cursor = "grab"; e.preventDefault(); } else space = false; return; }
    if (e.type !== "keydown") return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), { picked, view, size } = get();
    const run = (f: () => void) => { e.preventDefault(); f(); poke(); };
    if (mod) {
      if (k === "z") run(e.shiftKey ? store.redo : store.undo);
      else if (k === "y") run(store.redo);
      else if (k === "c") store.copyItems();
      else if (k === "x") { store.copyItems(); run(store.remove); }
      else if (k === "v") run(store.paste);
      else if (k === "d") run(() => store.twin(20 / view.z));
      else if (k === "g") run(e.shiftKey ? store.ungroup : store.group);
      else if (k === "a") run(() => store.pick(get().doc.items.filter((i) => !i.locked && !i.hidden).map((i) => i.id)));
      else if (k === "0") run(store.showAll);
      else if (k === "+" || k === "=") run(() => store.zoomAt(size.w / 2, size.h / 2, view.z * 1.4));
      else if (k === "-") run(() => store.zoomAt(size.w / 2, size.h / 2, view.z / 1.4));
      return;
    }
    if (k === "escape") return run(() => { if (scene.pen) endPen(); else if (get().tool !== "pick") setTool("pick"); else store.pick([]); });
    if (k === "enter" && scene.pen) return run(endPen);
    if (k === "delete" || k === "backspace") return run(() => { const i = nodeItem(); if (i && scene.node) dropNode(i); else store.remove(); });
    if (k.startsWith("arrow") && picked.length && !(t instanceof HTMLInputElement)) {
      const d = (e.shiftKey ? 10 : 1), dx = k === "arrowleft" ? -d : k === "arrowright" ? d : 0, dy = k === "arrowup" ? -d : k === "arrowdown" ? d : 0;
      return run(() => store.edit((i) => moveItem(i, move(dx, dy)), "nudge"));
    }
    if (k === "[" || k === "]") return run(() => store.order(k === "]" ? 1 : -1, e.shiftKey));
    if (e.altKey) return;
    const tool = ({ v: "pick", a: "nodes", p: "pen", b: "brush", f: "vine", s: "shape", t: "word", h: "hand", i: "drop" } as Record<string, Tool>)[k];
    if (tool) run(() => setTool(tool));
    if (k === "0") run(store.showAll);
  };
  // Without this the browser takes the focus away from the box that has just opened.
  const onMouse = (e: MouseEvent) => { if (!(e.target instanceof HTMLElement && e.target.closest("[data-ui]"))) e.preventDefault(); };
  const forget = () => { space = false; };
  const leave = () => { scene.hover = null; poke(); };

  const opts = { passive: false } as const;
  el.addEventListener("mousedown", onMouse);
  el.addEventListener("pointerdown", onDown); el.addEventListener("pointermove", onMove); el.addEventListener("pointerup", onUp); el.addEventListener("pointercancel", onCancel);
  el.addEventListener("dblclick", onDouble); el.addEventListener("wheel", onWheel, opts); el.addEventListener("pointerleave", leave);
  window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey); window.addEventListener("blur", forget);
  return () => {
    el.removeEventListener("mousedown", onMouse);
    el.removeEventListener("pointerdown", onDown); el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointercancel", onCancel);
    el.removeEventListener("dblclick", onDouble); el.removeEventListener("wheel", onWheel); el.removeEventListener("pointerleave", leave);
    window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); window.removeEventListener("blur", forget);
  };
}

const arrow = (h: Handle & { kind: "size" }, rot: number) => ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"][((Math.round((Math.atan2(h.hy, h.hx) + rot) / (Math.PI / 4)) % 4) + 4) % 4];

/** Draft of the pen, with the piece that follows the pointer. */
function sketch() {
  const p = scene.pen;
  if (!p) return;
  const k = p.k.map((x) => ({ ...x }));
  if (p.hover && !p.closed && k.length) k.push(knot(p.hover.x, p.hover.y, 0, 0, 0, 0));
  scene.draft = k.length > 1 ? { ...store.starter(""), kind: "path", subs: [{ k, closed: p.closed }] } : null;
}
export function endPen() {
  const p = scene.pen, { es } = get();
  scene.pen = null; scene.draft = null; scene.guides = [];
  if (p && p.k.length > 1) store.add({ ...store.starter(p.closed ? (es ? "Forma" : "Shape") : es ? "Trazo" : "Stroke"), kind: "path", subs: [{ k: p.k, closed: p.closed }], id: newId() }, false);
  poke();
}
export function setTool(tool: Tool) {
  if (scene.pen) endPen();
  scene.node = null; scene.hover = null;
  const { picked } = get();
  set({ tool, editing: null, ...(tool === "pick" || tool === "nodes" || tool === "drop" || tool === "hand" ? {} : picked.length ? { picked: [] } : {}) });
  poke();
}
/** Switches a point between corner and curve. */
function soften(item: Item & { subs: { k: Knot[]; closed: boolean }[] }, sub: number, i: number) {
  const s = item.subs[sub], n = s.k.length, k = s.k[i], sharp = !k.ix && !k.iy && !k.ox && !k.oy;
  const a = s.k[s.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = s.k[s.closed ? (i + 1) % n : Math.min(n - 1, i + 1)], x = (b.x - a.x) / 5, y = (b.y - a.y) / 5;
  const next = sharp ? { ...k, ix: -x, iy: -y, ox: x, oy: y } : { ...k, ix: 0, iy: 0, ox: 0, oy: 0 };
  store.change((l) => l.map((o) => (o.id === item.id && "subs" in o ? { ...o, subs: o.subs.map((q, m) => (m === sub ? { ...q, k: q.k.map((r, j) => (j === i ? next : r)) } : q)) } : o)));
  poke();
}
function dropNode(item: Item) {
  const n = scene.node!;
  scene.node = null;
  store.change((l) => l.flatMap((o) => {
    if (o.id !== item.id || !("subs" in o)) return [o];
    const subs = o.subs.map((s, a) => (a === n.sub ? { ...s, k: s.k.filter((_, b) => b !== n.i) } : s)).filter((s) => s.k.length > 1);
    return subs.length ? [{ ...o, subs }] : [];
  }));
}
