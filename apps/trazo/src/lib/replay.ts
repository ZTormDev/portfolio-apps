// Order and speed in which a sign paints itself.
import { copies, type Item } from "./model";

export type Turn = { item: Item; t0: number; t1: number };
const memo = new WeakMap<Item[], { turns: Turn[]; total: number }>();
export function timeline(items: Item[]) {
  const hit = memo.get(items);
  if (hit) return hit;
  let t = 150, end = 0;
  const turns = items.filter((i) => !i.hidden).map((item): Turn => {
    const long = item.kind === "vine" ? 1700 : item.kind === "word" ? (item.word.size > 90 ? 1300 : 600) : item.kind === "path" ? 500 : item.shape.type === "flower" ? 700 : 480;
    const next = item.kind === "vine" ? 460 : item.kind === "word" ? long * 0.75 : long * 0.62, turn = { item, t0: t, t1: t + long + Math.min(300, copies(item.echo).length * 20) };
    t += next;
    end = Math.max(end, turn.t1);
    return turn;
  });
  // Big signs are painted faster, so nobody waits more than nine seconds.
  const k = Math.min(1, 9000 / (end || 1)), done = { turns: turns.map((x) => ({ ...x, t0: x.t0 * k, t1: x.t1 * k })), total: end * k };
  memo.set(items, done);
  return done;
}
