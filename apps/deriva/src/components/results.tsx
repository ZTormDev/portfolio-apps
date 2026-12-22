"use client";

import { useState } from "react";
import type { Engine } from "@/game/engine";
import { goalsOf, STAGES } from "@/game/stages";
import { clock, count, words } from "@/lib/i18n";
import { poster } from "@/lib/poster";
import { cinema, home, next, start, useGame } from "@/lib/store";
import { Medal } from "./marks";

const TONES = ["#f2b233", "#c3c9cf", "#c9793f"];
export function Results({ engine }: { engine: Engine }) {
  const { lang, outcome: o, cinema: film } = useGame(), t = words[lang], [busy, setBusy] = useState(false);
  if (!o) return null;
  if (film) return <div className="film"><button type="button" className="plain" onClick={() => cinema(false)}>{t.back}</button></div>;
  const goals = goalsOf(o.stage, o.hour), top = Math.max(1, ...o.curves.map((c) => c.points)), last = STAGES[STAGES.length - 1].id === o.stage;
  const print = async () => { setBusy(true); await new Promise((r) => setTimeout(r, 40)); try { await poster(engine, o, lang); } finally { setBusy(false); } };
  const row = (label: string, medal: number, value: string, fresh: boolean, note: string, goal: string) => (
    <div className="score"><div className="medal">{medal >= 0 ? <Medal tone={TONES[medal]} /> : <svg viewBox="-50 -50 100 100" width="54" height="54" aria-hidden><circle r="24" fill="none" stroke="currentColor" strokeWidth="2.500" strokeDasharray="3 5" /></svg>}</div><div><p>{label}</p><b className="num">{value}</b><small>{fresh ? <strong>{note}</strong> : medal === 0 ? t.medals[0] : <>{medal > 0 && `${t.medals[medal]}. `}{t.forGold}: {goal}</>}</small></div></div>
  );
  return (
    <section className="sheet results" aria-label={t.back}>
      <h2>{t.stages[o.stage as keyof typeof t.stages]}<small>{t.hours[o.hour]}{o.assisted && <>. {t.driven}</>}</small></h2>
      {o.duel !== undefined && !o.assisted && <p className="duel" data-won={o.duel >= 0 ? "" : undefined}>{o.duel >= 0 ? t.won : t.beaten} {count(Math.abs(o.duel), lang, 1)} s</p>}
      {row(t.time, o.medal, clock(o.time), o.newTime, t.record, clock(goals.time[0], goals.time[0] % 1 ? 1 : 0))}
      {row(t.points, o.scoreMedal, count(o.points, lang), o.newPoints, t.recordPoints, count(goals.score[0], lang))}
      <figure><figcaption>{t.perCurve}</figcaption><div className="bars">{o.curves.map((c) => <div key={c.n} title={`${t.curve} ${c.n}: ${count(c.points, lang)}, ${Math.round(c.angle * 57.3)}°`}><i style={{ height: `${Math.max(2, (c.points / top) * 100)}%` }} data-top={c.points === top ? "" : undefined} /><span>{c.n}</span></div>)}</div></figure>
      <dl><div><dt>{t.angle}</dt><dd>{Math.round(o.angle * 57.3)}°</dd></div><div><dt>{t.longest}</dt><dd>{count(o.longest, lang, 1)} s</dd></div><div><dt>{t.top}</dt><dd>{Math.round(o.top * 3.6)} km/h</dd></div><div><dt>{t.hits}</dt><dd>{o.hits}</dd></div></dl>
      <div className="row"><button type="button" className="big" autoFocus onClick={() => start(o.assisted)}>{t.again}</button>{!last && <button type="button" className="big alt" onClick={next}>{t.next}</button>}</div>
      <div className="row"><button type="button" className="plain" disabled={busy} onClick={() => void print()}>{busy ? t.printing : t.poster}</button><button type="button" className="plain" onClick={() => cinema(true)}>{t.watch}</button><button type="button" className="plain" onClick={home}>{t.leave}</button></div>
    </section>
  );
}
