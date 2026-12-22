import { create } from "zustand";
import { communities, keepColors, pairs, rank, type Graph } from "./graph";
import { FIRST } from "./i18n";
import { PAINT } from "./palette";
import { findRoute, type Progress } from "./path";
import type { Article, Edge, Lang, Node, Route, Snapshot } from "./types";
import { inLanguage, look, mentions, ties } from "./wiki";

const FULL = 200;
const FAN = 12;
type Problem = "noLinks" | "failed" | "noRoute" | "same" | "full";
type Hung = Graph & { root: string; color: Map<string, number>; weight: Map<string, number>; route: Route | null };
type State = {
  lang: Lang;
  piece: Hung | null;
  before: Hung | null;
  selected: string | null;
  hovered: string | null;
  /** article whose links are being read */
  opening: string | null;
  loading: boolean;
  searching: Progress | null;
  problem: Problem | null;
};

export const useRoom = create<State>(() => ({ lang: "es", piece: null, before: null, selected: null, hovered: null, opening: null, loading: false, searching: null, problem: null }));
const { getState: get, setState: set } = useRoom;

function hang(root: string, nodes: Map<string, Node>, edges: Edge[], route: Route | null = null): Hung {
  const old = get().piece;
  const ids = [...nodes.keys()];
  const near = communities(ids, edges);
  const color = keepColors(near, old && old.root === root ? old.color : new Map(), PAINT.length);
  const score = rank(ids, edges);
  const rest = ids.filter((t) => t !== root).map((t) => score.get(t)!);
  const top = Math.max(...rest, 0.001);
  const low = Math.min(...rest, top);
  const weight = new Map(ids.map((t) => [t, Math.max(0, Math.min(1, (score.get(t)! - low) / (top - low || 1)))]));
  return { root, nodes, edges, color, weight, route };
}

const url = (params: Record<string, string | null>) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] !== null));
  if (get().lang === "en") q.set("lang", "en");
  history.replaceState(null, "", q.size ? `?${q}` : location.pathname);
};

/** Articles linked from one, the ones worth hanging first: those that link back are truly related. */
async function fan(lang: Lang, title: string, have: Set<string>, size: number) {
  const pick = async (named: string[]) => {
    if (!named.length) return [];
    const { articles, names } = await look(lang, named);
    const fresh = articles.filter((a) => !have.has(a.title) && a.title !== title);
    const mutual = new Set((await ties(lang, fresh.map((a) => a.title), [title])).map((e) => e.from));
    const place = new Map(named.map((t, i) => [names.get(t) ?? t, i]));
    const score = (a: Article) => (Math.pow(1 + a.visits, 0.2) * (a.image ? 1.6 : 1) * (mutual.has(a.title) ? 3 : 1)) / (1 + (place.get(a.title) ?? 40) * 0.03);
    return fresh.map((a) => ({ a, mutual: mutual.has(a.title), score: score(a) })).sort((x, y) => y.score - x.score);
  };
  const lead = await pick((await mentions(lang, title)).slice(0, 40));
  if (lead.filter((x) => x.mutual).length >= size * 0.75) return lead.slice(0, size).map((x) => x.a);
  const seen = new Set(lead.map((x) => x.a.title));
  const rest = await pick((await mentions(lang, title, true)).filter((t) => !seen.has(t)).slice(0, 80));
  return [...lead, ...rest].sort((x, y) => y.score - x.score).slice(0, size).map((x) => x.a);
}

let turn = 0;
export async function start(title: string) {
  const mine = ++turn;
  stopSearch();
  const { lang } = get();
  set({ loading: true, problem: null, opening: null });
  try {
    if (title === FIRST[lang]) {
      const ready = await fetch(`/pieces/${lang}.json`).then((r) => (r.ok ? (r.json() as Promise<Snapshot>) : null)).catch(() => null);
      if (mine !== turn) return;
      if (ready) {
        const nodes = new Map(ready.nodes.map((n) => [n.title, n]));
        const edges = ready.edges.map(([a, b]) => ({ from: ready.nodes[a].title, to: ready.nodes[b].title }));
        set({ piece: hang(ready.root, nodes, edges), before: null, selected: ready.root, hovered: null, loading: false });
        return url({});
      }
    }
    const { articles } = await look(lang, [title]);
    if (mine !== turn) return;
    const root = articles[0];
    if (!root) return set({ loading: false, problem: "failed" });
    const nodes = new Map<string, Node>([[root.title, { ...root, parent: null, opened: false }]]);
    set({ piece: hang(root.title, nodes, []), before: null, selected: root.title, hovered: null, loading: false });
    url({ t: root.title });
    await open(root.title);
    // two more branches, so the piece has a body from the start
    const kids = [...(get().piece?.nodes.values() ?? [])].filter((n) => n.parent === root.title && n.image);
    for (const k of kids.slice(0, 3)) {
      if (mine !== turn) return;
      await open(k.title, 7, true);
    }
  } catch {
    if (mine === turn) set({ loading: false, problem: "failed" });
  }
}

export async function open(title: string, size = FAN, quiet = false) {
  const { piece, lang, opening } = get();
  if (!piece || piece.route || (opening && !quiet) || piece.nodes.get(title)?.opened) return;
  if (piece.nodes.size >= FULL) return set({ problem: "full" });
  const mine = turn;
  set({ opening: title, problem: null });
  try {
    const found = await fan(lang, title, new Set(piece.nodes.keys()), Math.min(size, FULL - piece.nodes.size));
    const all = [...piece.nodes.keys(), ...found.map((a) => a.title)];
    const fresh = found.map((a) => a.title);
    const [out, into] = fresh.length ? await Promise.all([ties(lang, fresh, all), ties(lang, [...piece.nodes.keys()], fresh)]) : [[], []];
    const now = get().piece;
    if (mine !== turn || !now || now.route) return;
    const nodes = new Map(now.nodes);
    const from = nodes.get(title);
    if (!from) return;
    nodes.set(title, { ...from, opened: true });
    for (const a of found) if (!nodes.has(a.title)) nodes.set(a.title, { ...a, parent: title, opened: false });
    const edges = pairs([...now.edges, ...fresh.map((t) => ({ from: title, to: t })), ...out, ...into]).filter((e) => nodes.has(e.from) && nodes.has(e.to));
    set({ piece: hang(now.root, nodes, edges), problem: found.length || quiet ? null : "noLinks" });
  } catch {
    if (mine === turn && !quiet) set({ problem: "failed" });
  } finally {
    if (mine === turn) set({ opening: null });
  }
}

/** Takes an article away, and everything that hung only from it. */
export function remove(title: string) {
  const { piece } = get();
  if (!piece || title === piece.root) return;
  const nodes = new Map(piece.nodes);
  const parent = nodes.get(title)?.parent ?? piece.root;
  const drop = (t: string) => {
    nodes.delete(t);
    for (const n of [...nodes.values()]) if (n.parent === t) drop(n.title);
  };
  drop(title);
  const up = nodes.get(parent);
  if (up && ![...nodes.values()].some((n) => n.parent === parent)) nodes.set(parent, { ...up, opened: false });
  set({ piece: hang(piece.root, nodes, piece.edges.filter((e) => nodes.has(e.from) && nodes.has(e.to))), selected: parent, hovered: null });
}

export const select = (selected: string | null) => set({ selected, problem: null });
export const hover = (hovered: string | null) => set({ hovered });

let search: AbortController | null = null;
export function stopSearch() {
  search?.abort();
  search = null;
  set({ searching: null });
}

export async function join(a: string, b: string) {
  stopSearch();
  turn++;
  if (a === b) return set({ problem: "same" });
  const { lang } = get();
  const mine = (search = new AbortController());
  set({ searching: { stage: "read", checked: 0, total: 2 }, problem: null, opening: null, loading: false });
  try {
    const route = await findRoute(lang, a, b, (searching) => search === mine && set({ searching }), mine.signal);
    if (search !== mine) return;
    if (!route) return set({ searching: null, problem: "noRoute" });
    const { articles } = await look(lang, [...route.steps, ...route.also.flat()]);
    if (search !== mine) return;
    const known = new Map(articles.map((x) => [x.title, x]));
    const nodes = new Map<string, Node>();
    const edges: Edge[] = [];
    const add = (t: string, parent: string | null) => {
      const x = known.get(t);
      if (x && !nodes.has(t)) nodes.set(t, { ...x, parent, opened: false });
    };
    route.steps.forEach((t, i) => {
      add(t, i ? route.steps[i - 1] : null);
      if (i) edges.push({ from: route.steps[i - 1], to: t });
    });
    route.also.forEach((row, i) =>
      row.forEach((t) => {
        add(t, route.steps[i]);
        edges.push({ from: route.steps[i], to: t }, { from: t, to: route.steps[i + 2] });
      }),
    );
    const { piece, before } = get();
    set({
      searching: null, before: piece?.route ? before : piece, selected: null, hovered: null,
      piece: hang(route.steps[0], nodes, pairs(edges.filter((e) => nodes.has(e.from) && nodes.has(e.to))), route),
    });
    search = null;
    url({ de: a, a: b });
    void dress(route);
  } catch {
    if (search === mine) set({ searching: null, problem: "failed" });
  }
}

/** Hangs from every step a few of its own links, so each article of the route brings its world with it. */
async function dress(route: Route) {
  const { lang } = get();
  for (const step of route.steps) {
    const have = () => get().piece;
    const found = await fan(lang, step, new Set(have()?.nodes.keys()), route.steps.length > 3 ? 5 : 7).catch(() => []);
    const now = have();
    if (now?.route !== route) return;
    const nodes = new Map(now.nodes);
    const fresh = found.filter((a) => !nodes.has(a.title));
    for (const a of fresh) nodes.set(a.title, { ...a, parent: step, opened: false });
    set({ piece: hang(now.root, nodes, [...now.edges, ...fresh.map((a) => ({ from: step, to: a.title }))], route) });
  }
}

export function back() {
  const { before, lang } = get();
  stopSearch();
  if (!before) return void start(FIRST[lang]);
  set({ piece: before, before: null, selected: before.root, hovered: null, problem: null });
  url(before.root === FIRST[lang] ? {} : { t: before.root });
}

/** The same piece in the other language: Wikipedia knows how each article is called there. */
export async function speak(to: Lang) {
  const { lang, piece } = get();
  if (lang === to) return;
  const route = piece?.route?.steps;
  const want = route ? [route[0], route[route.length - 1]] : [piece?.root ?? FIRST[lang]];
  set({ lang: to, ...(route ? { piece: null, before: null } : {}) });
  document.documentElement.lang = to;
  const names = want[0] === FIRST[lang] && !route ? [FIRST[to]] : await inLanguage(lang, to, want).catch(() => []);
  if (route && names.length === 2) return join(names[0], names[1]);
  return start(names[0] ?? FIRST[to]);
}
