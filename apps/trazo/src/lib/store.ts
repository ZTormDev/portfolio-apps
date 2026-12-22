import { create } from "zustand";
import { allDocs, dropDoc, saveDoc } from "./db";
import { type Box, emptyBox, join, type M, move, scale } from "./geo";
import { baseStyle, baseVine, baseWord, type Doc, type Echo, type Item, moveItem, newId, type Shape, type Style, type Vine, type Word } from "./model";
import { boundsOf, painted } from "./paint";
import { sampleDoc } from "./samples";

export type Tool = "pick" | "nodes" | "pen" | "brush" | "vine" | "shape" | "word" | "hand" | "drop";
export type View = { x: number; y: number; z: number };
type Past = { items: Item[]; light: number };
export type EchoMode = "none" | "mirror" | "turn";

type State = {
  es: boolean;
  doc: Doc;
  /** False while the sign is one of the samples and nobody has touched it. */
  mine: boolean;
  docs: Doc[];
  picked: string[];
  tool: Tool;
  view: View;
  size: { w: number; h: number };
  past: Past[];
  next: Past[];
  /** What the next drawing will look like. */
  style: Style;
  vine: Vine;
  word: Word;
  shape: Shape["type"];
  echo: { mode: EchoMode; n: number; x: number; y: number; a: number };
  gloss: boolean;
  snap: boolean;
  /** Start of the replay, or 0. */
  replay: number;
  editing: string | null;
  /** The last thing drawn: its shape can still be adjusted while nothing is picked. */
  last: string | null;
  panel: "paint" | "layers" | null;
  note: string;
};

/** Tall screens start with the tall sign. */
const start = (es: boolean) => sampleDoc(typeof innerWidth !== "undefined" && innerWidth < innerHeight * 0.8 ? "pan" : "trazo", es);
const lang = () => typeof location === "undefined" || new URLSearchParams(location.search).get("lang") !== "en";
export const useSign = create<State>(() => ({
  es: lang(), doc: start(lang()), mine: false, docs: [], picked: [], tool: "pick", view: { x: 0, y: 0, z: 1 }, size: { w: 0, h: 0 }, past: [], next: [],
  style: baseStyle, vine: baseVine, word: baseWord, shape: "flower", echo: { mode: "none", n: 8, x: 800, y: 500, a: Math.PI / 2 },
  gloss: true, snap: true, replay: 0, editing: null, last: null, panel: null, note: "",
}));
const set = useSign.setState;
export const get = useSign.getState;

/* ---- History ---- */
let open: Past | null = null, saving = 0;
const HOLD = 700;
let lastKey = "", lastAt = 0;
function keep() {
  clearTimeout(saving);
  saving = window.setTimeout(() => {
    const { doc, mine } = get();
    if (!mine) return;
    void saveDoc({ ...doc, at: Date.now() }).then(async () => set({ docs: await allDocs() }));
  }, 600);
}
const remember = (p: Past) => {
  const { past, mine, doc } = get();
  set({ past: [...past.slice(-99), p], next: [], ...(mine ? {} : { mine: true, doc: { ...doc, id: newId() } }) });
};
const now = (): Past => ({ items: get().doc.items, light: get().doc.light });
/** Changes the items in one undoable step. Repeated changes with the same key join into one. */
export function change(f: (items: Item[]) => Item[], key = "") {
  if (!open) {
    const t = performance.now();
    if (!key || key !== lastKey || t - lastAt > HOLD) remember(now());
    lastKey = key; lastAt = t;
  }
  set((s) => ({ doc: { ...s.doc, items: f(s.doc.items) } }));
  keep();
}
/** A drag: everything between `grab` and `release` is one step. */
export const grab = () => { open = now(); lastKey = ""; };
export function release() {
  const p = open;
  open = null;
  if (p && (p.items !== get().doc.items || p.light !== get().doc.light)) { remember(p); keep(); }
}
export function abandon() {
  if (open) set((s) => ({ doc: { ...s.doc, ...open! } }));
  open = null;
}
export function setLight(light: number) {
  if (!open) { const t = performance.now(); if (lastKey !== "light" || t - lastAt > HOLD) remember(now()); lastKey = "light"; lastAt = t; }
  set((s) => ({ doc: { ...s.doc, light } }));
  keep();
}
const travel = (from: "past" | "next", to: "past" | "next") => () => {
  const s = get(), p = s[from][s[from].length - 1];
  if (!p || open) return;
  lastKey = "";
  const ids = new Set(p.items.map((i) => i.id));
  set({ [from]: s[from].slice(0, -1), [to]: [...s[to], now()], doc: { ...s.doc, ...p }, picked: s.picked.filter((i) => ids.has(i)), editing: null } as Partial<State>);
  keep();
};
export const undo = travel("past", "next");
export const redo = travel("next", "past");

/* ---- Selection ---- */
export const pickedItems = (s = get()) => s.doc.items.filter((i) => s.picked.includes(i.id));
export const pick = (ids: string[]) => set({ picked: ids, editing: null, last: null });
/** Every item of the same group. */
export function family(id: string) {
  const { items } = get().doc, g = items.find((i) => i.id === id)?.group;
  return g ? items.filter((i) => i.group === g && !i.locked && !i.hidden).map((i) => i.id) : [id];
}
export const edit = (f: (i: Item) => Item, key = "") => {
  const ids = new Set(get().picked);
  change((items) => items.map((i) => (ids.has(i.id) ? f(i) : i)), key);
};
/** Like `edit`, but reaches the last drawing when nothing is picked. */
function tune(f: (i: Item) => Item, key: string) {
  const { picked, last, doc } = get();
  if (picked.length) edit(f, key);
  else if (last && doc.items.some((i) => i.id === last)) change((items) => items.map((i) => (i.id === last ? f(i) : i)), key);
}
export function setStyle(p: Partial<Style>) {
  set((s) => ({ style: { ...s.style, ...p } }));
  const paint = "fill" in p || "fill2" in p || "line" in p || "cast" in p;
  if (get().picked.length || !paint) tune((i) => ({ ...i, style: { ...i.style, ...p } }), "style" + Object.keys(p));
}
export function setVine(p: Partial<Vine>) {
  set((s) => ({ vine: { ...s.vine, ...p } }));
  tune((i) => (i.kind === "vine" ? { ...i, vine: { ...i.vine, ...p } } : i), "vine" + Object.keys(p));
}
export function setWord(p: Partial<Word>) {
  set((s) => ({ word: { ...s.word, ...p, text: "" } }));
  if (get().picked.length) edit((i) => (i.kind === "word" ? { ...i, word: { ...i.word, ...p }, name: p.text !== undefined ? p.text || i.name : i.name } : i), "word" + Object.keys(p));
}
export const setShape = (p: Record<string, number | string>) => edit((i) => (i.kind === "shape" ? { ...i, shape: { ...i.shape, ...p } as Shape } : i), "shape" + Object.keys(p));
export const echoNow = (): Echo | null => {
  const { echo } = get();
  return echo.mode === "none" ? null : { n: echo.mode === "turn" ? echo.n : 1, mirror: true, x: echo.x, y: echo.y, a: echo.a };
};
export function setEcho(p: Partial<State["echo"]>) {
  set((s) => {
    const echo = { ...s.echo, ...p };
    if (p.mode && p.mode !== "none" && s.echo.mode === "none") {
      const own = pickedItems(s).find((i) => i.echo)?.echo, b = boundsOf(s.doc.items, s.doc.light);
      if (own) Object.assign(echo, { x: own.x, y: own.y, a: own.a });
      else if (Number.isFinite(b.x0)) Object.assign(echo, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, a: Math.PI / 2 });
    }
    return { echo };
  });
  const e = echoNow();
  tune((i) => (i.locked ? i : { ...i, echo: e }), "echo");
}

/* ---- Items ---- */
export function add(item: Item, select = true) {
  change((items) => [...items, item]);
  if (select) pick([item.id]);
  else set({ last: item.id });
}
export const remove = () => { const ids = new Set(get().picked); if (!ids.size) return; change((l) => l.filter((i) => !ids.has(i.id))); pick([]); };
let shelf: Item[] = [];
const fresh = (list: Item[], d: number) => {
  const groups = new Map<string, string>();
  return list.map((i) => {
    if (i.group && !groups.has(i.group)) groups.set(i.group, `${i.group.replace(/ \d+$/, "")} ${Math.floor(Math.random() * 900 + 100)}`);
    return { ...moveItem(i, move(d, d)), id: newId(), group: i.group && groups.get(i.group) };
  });
};
export const copyItems = () => { shelf = pickedItems(); };
export const paste = () => { if (!shelf.length) return; const l = fresh(shelf, 24 / get().view.z); shelf = l; change((i) => [...i, ...l]); pick(l.map((i) => i.id)); };
/** Leaves a copy behind and keeps moving the original. */
export function twin(d = 0) {
  const l = fresh(pickedItems(), d);
  if (!l.length) return;
  change((i) => [...i, ...l]);
  pick(l.map((i) => i.id));
}
export function order(dir: 1 | -1, all = false) {
  const ids = new Set(get().picked);
  change((items) => {
    if (all) { const a = items.filter((i) => !ids.has(i.id)), b = items.filter((i) => ids.has(i.id)); return dir > 0 ? [...a, ...b] : [...b, ...a]; }
    const l = items.slice();
    for (let n = 0; n < l.length; n++) {
      const i = dir > 0 ? l.length - 1 - n : n, j = i + dir;
      if (ids.has(l[i].id) && l[j] && !ids.has(l[j].id)) [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  });
}
export function group() {
  const ids = new Set(get().picked), { es, doc } = get();
  if (ids.size < 2) return;
  let n = 1;
  const name = es ? "Grupo" : "Group";
  while (doc.items.some((i) => i.group === `${name} ${n}`)) n++;
  change((items) => {
    const mine = items.filter((i) => ids.has(i.id)).map((i) => ({ ...i, group: `${name} ${n}` })), top = items.findLastIndex((i) => ids.has(i.id));
    return [...items.slice(0, top + 1).filter((i) => !ids.has(i.id)), ...mine, ...items.slice(top + 1)];
  });
}
export const ungroup = () => edit((i) => ({ ...i, group: undefined }));
export const patch = (id: string, p: Partial<Pick<Item, "name" | "hidden" | "locked">>) => {
  change((items) => items.map((i) => (i.id === id ? { ...i, ...p } : i)));
  if (p.hidden || p.locked) set((s) => ({ picked: s.picked.filter((i) => i !== id) }));
};
export const boxOf = (items: Item[], light: number): Box => items.reduce((b, i) => join(b, painted(i, light).own), emptyBox());
export type Side = "left" | "center" | "right" | "top" | "middle" | "bottom";
export function align(side: Side) {
  const s = get(), list = pickedItems(s), { light } = s.doc;
  // One item alone is aligned to the sign.
  const b = list.length > 1 ? boxOf(list, light) : boxOf(s.doc.items.filter((i) => !i.hidden), light);
  edit((i) => {
    const o = painted(i, light).own;
    const dx = side === "left" ? b.x0 - o.x0 : side === "right" ? b.x1 - o.x1 : side === "center" ? (b.x0 + b.x1 - o.x0 - o.x1) / 2 : 0;
    const dy = side === "top" ? b.y0 - o.y0 : side === "bottom" ? b.y1 - o.y1 : side === "middle" ? (b.y0 + b.y1 - o.y0 - o.y1) / 2 : 0;
    return dx || dy ? moveItem(i, move(dx, dy)) : i;
  });
}
export function spread(axis: "x" | "y") {
  const s = get(), list = pickedItems(s).map((i) => ({ i, b: painted(i, s.doc.light).own }));
  if (list.length < 3) return;
  const lo = axis === "x" ? "x0" : "y0", hi = axis === "x" ? "x1" : "y1";
  list.sort((a, b) => a.b[lo] - b.b[lo]);
  const total = list.reduce((n, l) => n + l.b[hi] - l.b[lo], 0), first = list[0].b[lo], last = Math.max(...list.map((l) => l.b[hi])), gap = (last - first - total) / (list.length - 1), to = new Map<string, number>();
  let at = first;
  for (const l of list) { to.set(l.i.id, at - l.b[lo]); at += l.b[hi] - l.b[lo] + gap; }
  edit((i) => moveItem(i, axis === "x" ? move(to.get(i.id) ?? 0, 0) : move(0, to.get(i.id) ?? 0)));
}
export function flip(axis: "x" | "y") {
  const s = get(), b = boxOf(pickedItems(s), s.doc.light), m: M = scale(axis === "x" ? -1 : 1, axis === "y" ? -1 : 1, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
  edit((i) => ({ ...moveItem({ ...i, rot: 0 }, m), rot: -i.rot }));
}

/* ---- View ---- */
export const zoomAt = (x: number, y: number, z: number) => set(({ view: v }) => {
  z = Math.max(0.04, Math.min(40, z));
  return { view: { z, x: v.x + x / v.z - x / z, y: v.y + y / v.z - y / z } };
});
export function showBox(b: Box, pad = 36, most = 8) {
  const { w, h } = get().size;
  if (!Number.isFinite(b.x0) || !w) return;
  const z = Math.min(most, (w - pad * 2) / Math.max(1, b.x1 - b.x0), (h - pad * 2) / Math.max(1, b.y1 - b.y0));
  set({ view: { z, x: (b.x0 + b.x1) / 2 - w / 2 / z, y: (b.y0 + b.y1) / 2 - h / 2 / z } });
}
/** Brushes keep the same size on the screen whatever the size of the sign. */
export const fitTools = () => set(({ view, style, vine, word }) => {
  const k = Math.max(0.4, Math.min(5, 0.69 / view.z)), r = (v: number) => Math.round(v * k * 2) / 2;
  return { style: { ...style, width: r(baseStyle.width), depth: r(baseStyle.depth) }, vine: { ...vine, size: r(baseVine.size) }, word: { ...word, size: Math.round(baseWord.size * k) } };
});
export const showAll = () => { const { doc, size } = get(); showBox(boundsOf(doc.items, doc.light), size.w < 600 ? 12 : 30); };

/* ---- Signs ---- */
export function openDoc(doc: Doc, mine: boolean) {
  set({ doc, mine, past: [], next: [], picked: [], editing: null, last: null, replay: 0, tool: "pick", echo: { ...get().echo, mode: "none" } });
  showAll();
  fitTools();
}
export function newDoc() {
  const { es } = get(), item: Item = {
    id: newId(), name: es ? "Tabla" : "Board", kind: "shape", rot: 0, echo: null, locked: true, m: move(800, 500),
    shape: { type: "rect", w: 1600, h: 1000, r: 60, corner: "scoop" }, style: { ...baseStyle, fill: "#0b5b45", fill2: "#083b30", light: 0, shade: 0, depth: 0 },
  };
  openDoc({ id: newId(), name: es ? "Letrero nuevo" : "New sign", items: [item], light: -2.2, at: 0 }, true);
}
export const loadDocs = async () => set({ docs: await allDocs() });
export const deleteDoc = async (id: string) => { await dropDoc(id); await loadDocs(); };
export const rename = (name: string) => { const s = get(); set({ doc: { ...s.doc, name, id: s.mine ? s.doc.id : newId() }, mine: true }); keep(); };

let quiet = 0;
export const say = (note: string) => { set({ note }); clearTimeout(quiet); quiet = window.setTimeout(() => set({ note: "" }), 2600); };
/** The style a new item starts with. */
export const starter = (name: string) => ({ id: newId(), name, rot: 0, echo: echoNow(), style: get().style });
