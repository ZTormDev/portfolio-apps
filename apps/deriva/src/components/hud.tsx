"use client";

import { useEffect, useRef, useState } from "react";
import type { Engine } from "@/game/engine";
import { CALM } from "@/game/race";
import { stageOf } from "@/game/stages";
import { clock, count, words } from "@/lib/i18n";
import { route } from "@/lib/route";
import { type Shown, useGame } from "@/lib/store";
import { STEP } from "@/world/world";
import { Arrow } from "./marks";
import { useThumbs } from "./touch";

const RAYS = 27, MAPW = 150, MAPH = 230;
const SUPERB = 700, grade = (points: number) => (points < 150 ? 0 : points < 400 ? 1 : points < SUPERB ? 2 : 3);

/** The browser works out how to draw each kind of sign the first time it meets it, and the picture stops for a tenth of a second. It meets them all here, almost invisible, while the car waits for the start. */
function Rehearsal({ lang }: { lang: "es" | "en" }) {
  const t = words[lang], digits = "0123456789";
  return (
    <div className="rehearsal" aria-hidden>
      <div className="combo"><p><b className="num">{digits}</b><i className="num">×{digits},.</i></p><small><span className="num">{digits}°</span><span>{t.close}</span></small></div>
      <ul className="notes">{t.grade.map((g, i) => <li key={g} data-top={i === 3 ? "" : undefined}><b>{t.curve} {digits}</b> <span>{g}</span> <em>{digits}</em></li>)}</ul>
      <p className="pop" data-kind="bank">+{digits}</p><p className="pop" data-kind="hit">{t.hit}<small> +{digits}</small></p>
      <p className="now">{t.start}</p><p className="wrong">{t.wrong}</p>
      {(["brake", "slide", "gas"] as const).map((k, i) => <p key={k} className="hold" data-step={k} data-side={i ? "r" : "l"}><i><svg viewBox="0 0 40 40"><path d="M27 7L11 20L27 33Z" fill="currentColor" /></svg></i><span>{t.hold[k]}</span></p>)}
      {[["0", "0"], ["1", "0"], ["1", "1"]].map(([near, hot], i) => <div key={i} className="next" data-side={i ? "r" : "l"} data-near={near} data-hot={hot}><i className="l"><Arrow side={-1} /></i><i className="r"><Arrow side={1} /></i><p><small>{i > 1 ? t.slow : t.curve}</small><b>{digits}</b></p><span className="num">{digits} m</span></div>)}
    </div>
  );
}

export function Hud({ engine }: { engine: Engine }) {
  const { lang, stage, hour, notes, view, phase, auto, best } = useGame(), t = words[lang], def = stageOf(stage), ease = hour === "nieve" ? 0.6 : 1, [novice] = useState(() => !Object.keys(best).length), touch = useThumbs(), box = useRef<HTMLDivElement>(null);
  // The dashboard is built again for each descent, so the map never changes under it.
  const [map] = useState(() => route(engine.world.road, def.from, def.to, MAPW, MAPH, 10, false)), [path] = useState(() => map.line(def.from, def.to));

  // Everything that changes on each frame is written straight to the page.
  useEffect(() => {
    const root = box.current!, $ = (n: string) => root.querySelector<HTMLElement>(`[data-n="${n}"]`)!, el = { time: $("time"), gap: $("gap"), points: $("points"), speed: $("speed"), gear: $("gear"), combo: $("combo"), sum: $("sum"), times: $("times"), close: $("close"), angle: $("angle"), next: $("next"), word: $("word"), num: $("num"), far: $("far"), me: $("me"), rival: $("rival"), count: $("count"), wrong: $("wrong"), needle: $("needle"), tips: $("tips"), hold: $("hold"), step: $("step") }, rays = [...root.querySelectorAll<SVGPathElement>("[data-ray]")];
    const first = engine.list.find((b) => b.from * STEP >= def.from)?.n ?? 1;
    const put = (e: HTMLElement, v: string) => { if (e.textContent !== v) e.textContent = v; }, show = (e: HTMLElement, on: boolean) => { const v = on ? "1" : "0"; if (e.dataset.on !== v) e.dataset.on = v; };
    return engine.listen((d) => {
      put(el.time, clock(d.time)); put(el.points, count(Math.round(d.points), lang)); put(el.speed, String(Math.round(d.speed))); put(el.gear, d.reverse ? t.reverse : String(d.gear));
      show(el.gap, d.gap !== null); if (d.gap !== null) { const even = Math.abs(d.gap) < 0.05; put(el.gap, `${even ? "" : d.gap > 0 ? "+" : "−"}${count(Math.abs(d.gap), lang, 1)}`); const good = d.gap < 0.05 ? "1" : "0"; if (el.gap.dataset.good !== good) el.gap.dataset.good = good; }
      const lit = Math.round((d.rpm / 7600) * RAYS); rays.forEach((r, i) => { const v = i < lit ? "1" : "0"; if (r.dataset.ray !== v) r.dataset.ray = v; });
      const c = d.combo, on = c.points > 30; show(el.combo, on); if (on) { put(el.sum, count(Math.round(c.points), lang)); put(el.times, `×${count(c.times, lang, 1)}`); put(el.angle, `${Math.round(Math.abs(d.slip) * 57.3)}°`); show(el.close, c.close); el.combo.style.setProperty("--fade", String(1 - c.calm / CALM)); }
      el.needle.style.transform = `rotate(${(d.slip * 57.3).toFixed(1)}deg)`;
      show(el.next, !!d.curve); if (d.curve) { put(el.num, String(d.curve.n)); put(el.far, d.far > 4 ? `${Math.round(d.far / 5) * 5} m` : ""); el.next.dataset.side = d.curve.side > 0 ? "r" : "l"; el.next.dataset.near = d.far < 45 ? "1" : "0"; el.next.dataset.hot = d.hot ? "1" : "0"; put(el.word, d.hot ? t.slow : t.curve); }
      // The first curves of somebody new come with instructions, one at a time: brake, throw it, keep the throttle. The keys are only there at the start.
      const turn = d.curve && (d.curve.side > 0 ? -d.slip : d.slip), help = !novice || engine.auto || !d.curve || d.curve.n - first > 2 || d.speed < 20 ? "" : d.hot ? "brake" : d.far < 16 && turn! < 0.3 ? "slide" : d.far < 1 && d.curve.n - first < 2 ? "gas" : ""; show(el.hold, !!help); if (help) { put(el.step, (touch ? t.slide : t.hold)[help]); el.hold.dataset.side = d.curve!.side > 0 ? "r" : "l"; el.hold.dataset.step = help; } show(el.tips, !engine.auto && (d.count > 0 || d.time < (novice ? 3.5 : 0.8)));
      const [x, y] = map.at(d.s); el.me.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`); show(el.rival, d.rivalS !== null); if (d.rivalS !== null) { const [u, v] = map.at(Math.min(def.to, d.rivalS)); el.rival.setAttribute("transform", `translate(${u.toFixed(1)} ${v.toFixed(1)})`); }
      show(el.count, d.count > 0); if (d.count) put(el.count, String(d.count)); show(el.wrong, d.wrong);
    });
  }, [engine, lang, map, def, t, novice, touch]);

  const text = (n: Shown) => n.kind === "curve" ? <><b>{t.curve} {n.n}</b> <span>{t.grade[grade(n.points * ease)]}</span> <em>{count(n.points, lang)}</em></> : null;
  return (
    <div className="hud" ref={box} data-phase={phase}>
      <div className="clock"><b data-n="time" className="num">0:00.00</b><span data-n="gap" data-on="0" className="num" /><p><span>{t.points}</span> <b data-n="points" className="num">0</b></p></div>
      <div className="next" data-n="next" data-on="0"><i className="l"><Arrow side={-1} /></i><i className="r"><Arrow side={1} /></i><p><small data-n="word">{t.curve}</small><b data-n="num" /></p><span data-n="far" className="num" /></div>
      <svg className="map" viewBox={`0 0 ${MAPW} ${MAPH}`} aria-hidden><path d={path} className="edge" /><path d={path} className="road" /><g data-n="rival" data-on="0"><circle r="5" className="other" /></g><g data-n="me"><circle r="6.500" className="mine" /></g></svg>
      <div className="combo" data-n="combo" data-on="0"><p><b data-n="sum" className="num" /><i data-n="times" className="num" /></p><small><span data-n="angle" className="num" /><span data-n="close" data-on="0">{t.close}</span></small></div>
      <ul className="notes" aria-live="polite">{notes.filter((n) => n.kind === "curve").map((n) => <li key={n.id} data-top={n.kind === "curve" && n.points * ease >= SUPERB ? "" : undefined}>{text(n)}</li>)}</ul>
      {notes.filter((n) => n.kind === "bank" || n.kind === "hit").slice(-1).map((n) => <p key={n.id} className="pop" data-kind={n.kind}>{n.kind === "bank" ? `+${count(n.points, lang)}` : <>{t.hit}{n.kind === "hit" && n.points > 0 && <small> +{count(n.points, lang)}</small>}</>}</p>)}
      <div className="dial">
        <svg viewBox="-150 -150 300 150" aria-hidden>
          {Array.from({ length: RAYS }, (_, i) => <path key={i} data-ray="0" className={i > RAYS - 5 ? "red" : undefined} d={i % 2 ? "M-4 -103L0 -126L4 -103Z" : "M-5.500 -103L0 -142L5.500 -103Z"} transform={`rotate(${-90 + ((i + 0.5) * 180) / RAYS})`} />)}
          <circle r="96" className="disc" /><g data-n="needle"><path d="M-7 -96L0 -80L7 -96Z" className="tip" /></g>
        </svg>
        <p><b data-n="speed" className="num">0</b><small>km/h</small></p><i data-n="gear" className="num">1</i>
      </div>
      {phase === "count" && <Rehearsal lang={lang} />}
      <p className="count num" data-n="count" data-on="0" />{phase === "run" && <p className="now">{t.start}</p>}
      <dl className="tips" data-n="tips" data-on="0">{touch ? <dd>{t.alone}</dd> : t.tips.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="hold" data-n="hold" data-on="0"><i><svg viewBox="0 0 40 40" aria-hidden><path d="M27 7L11 20L27 33Z" fill="currentColor" /></svg></i><span data-n="step" /></p>
      <p className="wrong" data-n="wrong" data-on="0">{t.wrong}</p>
      {auto && !view && <p className="view">{t.driving}</p>}
      {view && <p className="view">{t.view[view as keyof typeof t.view]}</p>}
    </div>
  );
}
