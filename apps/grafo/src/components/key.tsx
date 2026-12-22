"use client";

import { words } from "@/lib/i18n";
import { PAINT } from "@/lib/palette";
import { hover, select, useRoom } from "@/lib/store";

const CUTS = [
  "M12 1.5c6 0 10.5 4 10.5 10S18 22.5 12 22.5 1.5 18 1.5 12 6 1.5 12 1.5Z",
  "M3 14C3 6 12 1 20 3c3 8-2 18-11 18-4 0-6-3-6-7Z",
  "M12 2c4 0 11 12 10 16s-19 4-20 0S8 2 12 2Z",
  "M6 3c6-3 16 1 16 8s-6 6-9 9-9 2-11-4S1 6 6 3Z",
];

/** One painted cut for each subject, named after its best connected article. */
export function Key() {
  const lang = useRoom((s) => s.lang);
  const piece = useRoom((s) => s.piece);
  if (!piece || piece.route || piece.nodes.size < 6) return null;
  // the article with most links inside its own group speaks for it
  const inside = new Map<string, number>();
  for (const e of piece.edges)
    if (piece.color.get(e.from) === piece.color.get(e.to)) for (const t of [e.from, e.to]) inside.set(t, (inside.get(t) ?? 0) + (t === piece.root ? 0 : 1));
  const groups = new Map<number, { size: number; best: string }>();
  for (const [t, c] of piece.color) {
    const g = groups.get(c) ?? { size: 0, best: t };
    groups.set(c, { size: g.size + 1, best: (inside.get(t) ?? 0) > (inside.get(g.best) ?? 0) ? t : g.best });
  }
  const w = words[lang];
  const list = [...groups].filter(([, g]) => g.size > 2).sort((a, b) => b[1].size - a[1].size).slice(0, 7);
  return (
    <aside className="key" aria-label={w.groups}>
      <p className="mb-2 text-[12px] text-soft">{w.size(piece.nodes.size, piece.edges.length)}</p>
      <ul>
        {list.map(([c, g]) => (
          <li key={c}>
            <button type="button" onClick={() => select(g.best)} onPointerEnter={() => hover(g.best)} onPointerLeave={() => hover(null)}>
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
                <path d={CUTS[c % CUTS.length]} fill={PAINT[c % PAINT.length]} />
              </svg>
              {g.best}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
