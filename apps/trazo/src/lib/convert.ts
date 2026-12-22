// Turning words and shapes into plain paths, and joining or cutting paths.
import { type M, moveSubs, type Sub, subsGeo } from "./geo";
import { copies, type Item, newId } from "./model";
import { shapeSubs } from "./shapes";
import { change, get as state, pick, pickedItems, say } from "./store";
import { wordSubs } from "./word";

/** Outline of an item that can be edited point by point, or null. */
export function outlineOf(i: Item): Sub[] | null {
  if (i.kind === "path") return i.subs;
  if (i.kind === "word") { const s = wordSubs(i.word); return s && moveSubs(i.m, s); }
  if (i.kind === "shape") { const s = shapeSubs(i.shape); return s.length ? moveSubs(i.m, s) : null; }
  return null;
}
export function toPath(i: Item): Item | null {
  const subs = outlineOf(i);
  if (!subs) return null;
  const { id, name, style, echo, group, hidden, locked } = i;
  return { id, name, style, echo, group, hidden, locked, rot: 0, kind: "path", subs };
}

export type Cut = "unite" | "subtract" | "intersect" | "exclude";
export async function combine(how: Cut) {
  const { es, doc } = state(), list = pickedItems().filter((i) => outlineOf(i)?.some((s) => s.closed));
  if (list.length < 2) { say(es ? "Elige dos o más formas cerradas" : "Pick two or more closed shapes"); return; }
  const mod = await import("paper/dist/paper-core"), paper = (mod.default ?? mod) as typeof import("paper/dist/paper-core");
  const scope = new paper.PaperScope();
  scope.setup(new scope.Size(1, 1));
  const shapes = list.map((i) => {
    const subs = outlineOf(i)!;
    return copies(i.echo).map((m: M) => new scope.CompoundPath({ pathData: subsGeo(moveSubs(m, subs)).svg(3), insert: false }) as paper.PathItem).reduce((a, b) => a.unite(b, { insert: false }));
  });
  const done = shapes.slice(1).reduce((a, b) => a[how](b, { insert: false }), shapes[0]);
  const paths = ("children" in done && done.children ? done.children : [done]) as paper.Path[];
  const subs: Sub[] = paths.filter((p) => p.segments?.length > 1).map((p) => ({
    closed: true,
    k: p.segments.map((s) => ({ x: s.point.x, y: s.point.y, ix: s.handleIn.x, iy: s.handleIn.y, ox: s.handleOut.x, oy: s.handleOut.y, w: 1 })),
  }));
  scope.project.remove();
  if (!subs.length) { say(es ? "Esas formas no se tocan" : "Those shapes don't touch"); return; }
  const first = list[0], ids = new Set(list.map((i) => i.id)), id = newId(), top = doc.items.findLastIndex((i) => ids.has(i.id));
  change((items) => items.flatMap((i, n) => [
    ...(ids.has(i.id) ? [] : [i]),
    ...(n === top ? [{ id, name: es ? "Forma unida" : "Joined shape", style: first.style, echo: null, group: first.group, rot: 0, kind: "path" as const, subs }] : []),
  ]));
  pick([id]);
}
