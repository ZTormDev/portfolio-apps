import type { Edge, Node } from "./types";

export type Graph = { nodes: Map<string, Node>; edges: Edge[] };

/** PageRank over the articles in the room: who the others point to. */
export function rank(nodes: string[], edges: Edge[]) {
  const n = nodes.length;
  const at = new Map(nodes.map((t, i) => [t, i]));
  const out: number[][] = nodes.map(() => []);
  for (const e of edges) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (a !== undefined && b !== undefined) out[a].push(b);
  }
  let r = new Float64Array(n).fill(1 / n);
  for (let k = 0; k < 24; k++) {
    const next = new Float64Array(n).fill(0.15 / n);
    let lost = 0;
    for (let i = 0; i < n; i++) {
      if (!out[i].length) lost += r[i];
      else for (const j of out[i]) next[j] += (0.85 * r[i]) / out[i].length;
    }
    for (let i = 0; i < n; i++) next[i] += (0.85 * lost) / n;
    r = next;
  }
  return new Map(nodes.map((t, i) => [t, r[i] * n]));
}

/** Communities by modularity (Louvain), so articles about the same matter share a colour. Above 1, `fine` gives more and smaller groups. */
export function communities(nodes: string[], edges: Edge[], fine = 1.55) {
  const at = new Map(nodes.map((t, i) => [t, i]));
  let links = nodes.map(() => new Map<number, number>());
  for (const e of edges) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (a === undefined || b === undefined || a === b) continue;
    links[a].set(b, (links[a].get(b) ?? 0) + 1);
    links[b].set(a, (links[b].get(a) ?? 0) + 1);
  }
  let label = nodes.map((_, i) => i);
  for (let level = 0; level < 4; level++) {
    const n = links.length;
    const degree = links.map((m) => [...m.values()].reduce((s, v) => s + v, 0));
    const total = degree.reduce((s, v) => s + v, 0) || 1;
    const home = links.map((_, i) => i);
    const sum = degree.slice();
    let moved = true;
    for (let pass = 0; moved && pass < 12; pass++) {
      moved = false;
      for (let i = 0; i < n; i++) {
        const near = new Map<number, number>();
        for (const [j, w] of links[i]) if (j !== i) near.set(home[j], (near.get(home[j]) ?? 0) + w);
        sum[home[i]] -= degree[i];
        let best = home[i];
        let gain = (near.get(best) ?? 0) - (fine * sum[best] * degree[i]) / total;
        for (const [c, w] of near) {
          const g = w - (fine * sum[c] * degree[i]) / total;
          if (g > gain + 1e-9) {
            gain = g;
            best = c;
          }
        }
        if (best !== home[i]) moved = true;
        home[i] = best;
        sum[best] += degree[i];
      }
    }
    const names = [...new Set(home)];
    if (names.length === n) break;
    const index = new Map(names.map((c, i) => [c, i]));
    label = label.map((l) => index.get(home[l])!);
    const next = names.map(() => new Map<number, number>());
    links.forEach((m, i) => {
      const a = index.get(home[i])!;
      for (const [j, w] of m) {
        const b = index.get(home[j])!;
        next[a].set(b, (next[a].get(b) ?? 0) + w);
      }
    });
    links = next;
  }
  return new Map(nodes.map((t, i) => [t, label[i]]));
}

/** Colours stay with their group while it grows: each new community takes the colour most of its members had. */
export function keepColors(now: Map<string, number>, before: Map<string, number>, colors: number) {
  const sizes = new Map<number, number>();
  for (const c of now.values()) sizes.set(c, (sizes.get(c) ?? 0) + 1);
  const taken = new Set<number>();
  const color = new Map<number, number>();
  for (const [c] of [...sizes].sort((a, b) => b[1] - a[1])) {
    const votes = new Map<number, number>();
    for (const [t, k] of now) if (k === c && before.has(t)) votes.set(before.get(t)!, (votes.get(before.get(t)!) ?? 0) + 1);
    const wish = [...votes].sort((a, b) => b[1] - a[1]).find(([v]) => !taken.has(v))?.[0];
    let free = 0;
    while (taken.has(free) && free < colors - 1) free++;
    const pick = wish ?? free;
    taken.add(pick);
    color.set(c, pick);
  }
  return new Map([...now].map(([t, c]) => [t, color.get(c)!]));
}

/** Edges worth a thick wire: the one each article was opened from. The rest are thin. */
export const isMain = (g: Graph, e: Edge) => g.nodes.get(e.to)?.parent === e.from || g.nodes.get(e.from)?.parent === e.to;

/** One wire per pair, whatever the direction. */
export function pairs(edges: Edge[]) {
  const seen = new Set<string>();
  return edges.filter((e) => {
    const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
