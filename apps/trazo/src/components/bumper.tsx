"use client";

import type { Words } from "@/lib/i18n";
import { showAll, useSign, zoomAt } from "@/lib/store";
import { Icon } from "./icons";

/** Who painted it, on a number plate. */
export function Plate({ w }: { w: Words }) {
  const es = useSign((s) => s.es);
  return (
    <p className="plate">
      <span>{w.made}</span> <a href="https://ztormdev.vercel.app" target="_blank" rel="noreferrer">Sebastián Soto</a>
      <a href="https://github.com/ZTormDev/portfolio-apps/tree/main/apps/trazo" target="_blank" rel="noreferrer">{w.code}</a>
      <button type="button" onClick={() => { const u = new URL(location.href); if (es) u.searchParams.set("lang", "en"); else u.searchParams.delete("lang"); history.replaceState(null, "", u); useSign.setState({ es: !es }); }}>{w.lang}</button>
    </p>
  );
}

export function Bumper({ w }: { w: Words }) {
  const z = useSign((s) => s.view.z), size = useSign((s) => s.size), gloss = useSign((s) => s.gloss), snap = useSign((s) => s.snap);
  const zoom = (k: number) => zoomAt(size.w / 2, size.h / 2, z * k);
  return (
    <footer className="bumper">
      <div>
        <button type="button" onClick={() => zoom(1 / 1.35)} title={w.zoomOut} aria-label={w.zoomOut}><Icon name="minus" size={13} /></button>
        <button type="button" className="num" onClick={() => zoom(1 / z)} title="100 %">{Math.round(z * 100)} %</button>
        <button type="button" onClick={() => zoom(1.35)} title={w.zoomIn} aria-label={w.zoomIn}><Icon name="plus" size={13} /></button>
        <button type="button" onClick={showAll}><Icon name="fit" size={14} />{w.fit}</button>
        <button type="button" className="lamp" aria-pressed={gloss} onClick={() => useSign.setState({ gloss: !gloss })}>{w.gloss}</button>
        <button type="button" className="lamp" aria-pressed={snap} onClick={() => useSign.setState({ snap: !snap })}>{w.snap}</button>
      </div>
      <Plate w={w} />
    </footer>
  );
}
