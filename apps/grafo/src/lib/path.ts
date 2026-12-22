import type { Lang, Route } from "./types";
import { linksOf, linksTo, look, ties } from "./wiki";

export type Progress = { stage: "read" | "cross"; checked: number; total: number };
const WIDE = 9;

/** Most visited first: a route through articles people know reads better. */
async function known(lang: Lang, titles: string[], limit: number) {
  const { articles, names } = await look(lang, titles.slice(0, limit));
  const visits = new Map(articles.map((a) => [a.title, a.visits]));
  const score = (t: string) => visits.get(names.get(t) ?? t) ?? 0;
  return titles.slice(0, limit).filter((t) => names.has(t)).sort((a, b) => score(b) - score(a));
}

/**
 * Searches from both ends at once: links that leave A, and links that arrive to B.
 * Up to two steps the answer is exact; three steps cross both lists in batches, best known articles first.
 */
export async function findRoute(lang: Lang, a: string, b: string, tell: (p: Progress) => void, signal: AbortSignal): Promise<Route | null> {
  tell({ stage: "read", checked: 0, total: 2 });
  const [out, back] = await Promise.all([linksOf(lang, a, signal), linksTo(lang, b, signal)]);
  tell({ stage: "read", checked: out.titles.length + back.titles.length, total: 0 });
  if (out.titles.includes(b) || back.titles.includes(a)) return { steps: [a, b], also: [], exact: true };

  const target = new Set(back.titles);
  const shared = out.titles.filter((t) => target.has(t) && t !== a && t !== b);
  if (shared.length) {
    const best = (await known(lang, shared, 120)).slice(0, WIDE);
    if (best.length) return { steps: [a, best[0], b], also: [best.slice(1)], exact: true };
  }

  // a page can also be reached through links we did not read from its side; ask for them directly
  const left = await known(lang, sample(out.titles, 400), 400);
  const right = await known(lang, sample(back.titles, 400), 400);
  signal.throwIfAborted();
  if (!left.length || !right.length) return null;
  const size = 40;
  const cells: [number, number][] = [];
  for (let i = 0; i * size < left.length; i++) for (let j = 0; j * size < right.length; j++) cells.push([i, j]);
  cells.sort((p, q) => p[0] + p[1] - (q[0] + q[1]));
  let checked = 0;
  for (const [i, j] of cells) {
    signal.throwIfAborted();
    const x = left.slice(i * size, (i + 1) * size);
    const y = right.slice(j * size, (j + 1) * size);
    const found = (await ties(lang, x, y)).filter((e) => e.from !== b && e.to !== a);
    checked += x.length * y.length;
    tell({ stage: "cross", checked, total: left.length * right.length });
    if (!found.length) continue;
    const rank = (e: { from: string; to: string }) => left.indexOf(e.from) + right.indexOf(e.to);
    found.sort((p, q) => rank(p) - rank(q));
    const [first] = found;
    const xs = [...new Set(found.filter((e) => e.to === first.to).map((e) => e.from))].filter((t) => t !== first.from).slice(0, 5);
    const ys = [...new Set(found.filter((e) => e.from === first.from).map((e) => e.to))].filter((t) => t !== first.to).slice(0, 5);
    return { steps: [a, first.from, first.to, b], also: [xs, ys], exact: out.whole && back.whole };
  }
  return null;
}

/** Spreads the pick over the whole list, which comes in the order pages were created or named. */
function sample<T>(all: T[], n: number) {
  if (all.length <= n) return all;
  return Array.from({ length: n }, (_, i) => all[Math.floor((i * all.length) / n)]);
}
