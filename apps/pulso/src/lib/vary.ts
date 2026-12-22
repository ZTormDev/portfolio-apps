import { DEGREES, rest, STEPS, TONAL, type Pattern } from "@/engine/song";

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const may = (p: number) => Math.random() < p;

/** Changes a few stitches the way a player would: the first beat stays, the edges move. */
export function vary(p: Pattern): Pattern {
  const out = structuredClone(p);
  out.forEach((t, i) => {
    const used = t.flatMap((s, k) => (s.v ? [k] : []));
    if (!used.length) return;
    if (i < TONAL) {
      const free = t.flatMap((s, k) => (!s.v && (i ? k % 2 === 1 || i > 2 : k > 8) ? [k] : []));
      if (free.length && may(0.6)) t[pick(free)] = { ...rest(), v: 1, p: may(0.4) ? 2 : 0 };
      const loose = used.filter((k) => t[k].v < 3 && k % 4);
      if (loose.length > 1 && may(0.4)) t[pick(loose)] = rest();
      if (i >= 2 && i !== 5 && may(0.35)) {
        const late = used.filter((k) => k > 9);
        if (late.length) t[pick(late)].r = pick([2, 3]);
      }
      return;
    }
    const notes = [...new Set(used.map((k) => t[k].n))];
    for (const k of used) {
      if (k === 0 || !may(i === 7 ? 0.2 : 0.35)) continue;
      const near = t[k].n + pick([-2, -1, 1, 2]);
      t[k].n = may(0.5) ? pick(notes) : Math.max(0, Math.min(DEGREES - 1, near));
    }
    if (i !== 7 && may(0.5)) {
      const k = pick(used.filter((x) => x > 0).concat(used));
      const to = (k + pick([-1, 1, 2]) + STEPS) % STEPS;
      if (!t[to].v && k) {
        t[to] = { ...t[k], len: 1 };
        t[k] = rest();
      }
    }
  });
  return out;
}
