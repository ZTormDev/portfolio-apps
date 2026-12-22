"use client";

import { useRef, useState } from "react";
import type { Words } from "@/lib/i18n";
import type { Item } from "@/lib/model";
import { poke, scene } from "@/lib/scene";
import { change, patch, pick, useSign } from "@/lib/store";
import { Icon } from "./icons";
import { Thumb } from "./thumb";

const none: Item[] = [];
export function Layers({ w }: { w: Words }) {
  const items = useSign((s) => s.doc.items), picked = useSign((s) => s.picked), light = useSign((s) => s.doc.light);
  const [shut, setShut] = useState<string[]>([]), [name, setName] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), drag = useRef<string | null>(null), list = useRef<HTMLUListElement>(null);
  const top = items.slice().reverse(), rows: ({ group: string; items: Item[] } | Item)[] = [];
  for (const i of top) {
    const last = rows[rows.length - 1];
    if (!i.group) rows.push(i);
    else if (last && "items" in last && last.group === i.group) last.items.push(i);
    else rows.push({ group: i.group, items: [i] });
  }
  /** Leaves the dragged layer just above the one under the pointer. */
  const drop = (id: string, target: string) => change((l) => {
    const one = l.find((i) => i.id === id), rest = l.filter((i) => i.id !== id), n = rest.findIndex((i) => i.id === target);
    return one && n >= 0 ? [...rest.slice(0, n + 1), { ...one, group: rest[n].group }, ...rest.slice(n + 1)] : l;
  });
  const under = (e: React.PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-layer]"); return el && list.current?.contains(el) ? el.dataset.layer! : null; };
  const select = (ids: string[], e: { shiftKey: boolean; ctrlKey: boolean }) => pick(e.shiftKey || e.ctrlKey ? (ids.every((i) => picked.includes(i)) ? picked.filter((i) => !ids.includes(i)) : [...new Set([...picked, ...ids])]) : ids);

  const row = (i: Item, deep: boolean) => (
    <li key={i.id} data-layer={i.id} data-on={picked.includes(i.id) || undefined} data-deep={deep || undefined} data-off={i.hidden || undefined} data-over={over === i.id || undefined} onPointerEnter={() => { if (!i.locked) { scene.hover = i.id; poke(); } }} onPointerLeave={() => { scene.hover = null; poke(); }}>
      <button type="button" className="name" title={w.rename} onClick={(e) => { if (!i.locked) select([i.id], e); }} onDoubleClick={() => setName(i.id)}
        onPointerDown={(e) => { if (e.pointerType !== "touch") { drag.current = i.id; e.currentTarget.setPointerCapture(e.pointerId); } }}
        onPointerMove={(e) => { if (drag.current) { const t = under(e); setOver(t === drag.current ? null : t); } }}
        onPointerUp={(e) => { const t = drag.current && under(e); if (t && t !== drag.current) drop(drag.current!, t); drag.current = null; setOver(null); }}
        onPointerCancel={() => { drag.current = null; setOver(null); }}>
        <Thumb items={i.echo ? [{ ...i, echo: null }] : [i]} light={light} w={30} h={24} pad={1} />
        {name !== i.id && <span>{i.name}</span>}
        {i.echo && name !== i.id && <b>×{Math.max(1, i.echo.n) * (i.echo.mirror ? 2 : 1)}</b>}
      </button>
      {name === i.id && <input autoFocus defaultValue={i.name} aria-label={i.name} onFocus={(e) => e.target.select()} onBlur={(e) => { patch(i.id, { name: e.target.value.trim() || i.name }); setName(null); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setName(null); }} />}
      <button type="button" data-set={i.hidden || undefined} onClick={() => patch(i.id, { hidden: !i.hidden })} title={i.hidden ? w.show : w.hide} aria-label={`${i.hidden ? w.show : w.hide}: ${i.name}`}><Icon name={i.hidden ? "shut" : "eye"} size={16} /></button>
      <button type="button" data-set={i.locked || undefined} onClick={() => patch(i.id, { locked: !i.locked })} title={i.locked ? w.unlock : w.lock} aria-label={`${i.locked ? w.unlock : w.lock}: ${i.name}`}><Icon name={i.locked ? "lock" : "open"} size={15} /></button>
    </li>
  );
  return (
    <section className="layers" aria-label={w.layers}>
      <h2>{w.layers}</h2>
      {!items.length && <p>{w.empty}</p>}
      <ul ref={list}>
        {rows.map((r) => {
          if (!("items" in r)) return row(r, false);
          const ids = r.items.filter((i) => !i.locked).map((i) => i.id), closed = shut.includes(r.group), key = r.items[0].id;
          return [
            <li key={`g${key}`} className="group" data-on={(ids.length > 0 && ids.every((i) => picked.includes(i))) || undefined}>
              <button type="button" className="fold" aria-expanded={!closed} aria-label={r.group} onClick={() => setShut((s) => (closed ? s.filter((x) => x !== r.group) : [...s, r.group]))}><Icon name="down" size={11} turn={closed ? -90 : 0} /></button>
              <button type="button" className="name" onClick={(e) => select(ids, e)}><span>{r.group}</span></button>
            </li>,
            ...(closed ? none : r.items).map((i) => row(i, true)),
          ];
        })}
      </ul>
    </section>
  );
}
