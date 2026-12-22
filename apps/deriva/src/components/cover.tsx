"use client";

import { useMemo } from "react";
import { LIVERIES } from "@/draw/car";
import { LOOKS } from "@/draw/palette";
import type { Engine, Rival } from "@/game/engine";
import { HOURS, STAGES } from "@/game/stages";
import { clock, count, words } from "@/lib/i18n";
import { route } from "@/lib/route";
import { mute, pick, slot, speak, start, useGame } from "@/lib/store";
import { STEP } from "@/world/world";
import { CarMark, HourMark, Speaker } from "./marks";

export function Cover({ engine }: { engine: Engine }) {
  const { lang, stage, hour, livery, rival, best, muted } = useGame(), t = words[lang], road = engine.world.road, def = STAGES.find((s) => s.id === stage)!;
  const map = useMemo(() => route(road, STAGES[3].from, STAGES[3].to, 330, 112, 9, true), [road]);
  const bends = engine.list.filter((b) => b.from * STEP >= def.from && b.to * STEP <= def.to).length, drop = Math.round(road.y[Math.round(def.from / STEP)] - road.y[Math.round(def.to / STEP)]), mine = best[slot(stage, hour)], hasGhost = !!mine;
  return (
    <div className="cover">
      <header>
        <div><p>{t.where}</p><footer><a href="https://ztormdev.vercel.app" target="_blank" rel="noreferrer">Sebastián Soto</a><a href="https://github.com/ZTormDev/portfolio-apps/tree/main/apps/deriva" target="_blank" rel="noreferrer">{t.code}</a><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></footer></div>
        <nav>
          <button type="button" onClick={() => speak(lang === "es" ? "en" : "es")} lang={lang === "es" ? "en" : "es"}>{t.lang}</button>
          <button type="button" onClick={mute} aria-label={muted ? t.unmute : t.mute} title={muted ? t.unmute : t.mute}><Speaker off={muted} /></button>
        </nav>
      </header>
      <h1 className="sr-only">Deriva</h1>
      <section className="band">
        <fieldset className="stages">
          <legend>{t.stage}</legend>
          <div className="list">{STAGES.map((s) => <button key={s.id} type="button" data-pick aria-pressed={s.id === stage} onClick={() => pick({ stage: s.id })}>{t.stages[s.id as keyof typeof t.stages]}</button>)}</div>
          <div className="plan">
            <svg viewBox="0 0 330 112" aria-hidden><path d={map.line(STAGES[3].from, STAGES[3].to)} className="all" /><path d={map.line(def.from, def.to)} className="on" /><circle cx={map.at(def.from)[0]} cy={map.at(def.from)[1]} r="4.500" /></svg>
            <p>{count((def.to - def.from) / 1000, lang, 1)} km, {bends} {t.bends}, {drop} m {t.down}<br />{mine ? <>{t.best}: <b>{clock(mine.time)}</b>, <b>{count(mine.points, lang)}</b> {t.points.toLowerCase()}</> : t.none}</p>
          </div>
        </fieldset>
        <fieldset className="hours"><legend>{t.hour}</legend><div>{HOURS.map((h) => <button key={h} type="button" data-pick aria-pressed={h === hour} onClick={() => pick({ hour: h })}><HourMark i={LOOKS[h].inks} night={LOOKS[h].night} snow={h === "nieve"} /><span>{t.hours[h]}</span></button>)}</div></fieldset>
        <fieldset className="cars"><legend>{t.car}</legend><div>{LIVERIES.map((l) => <button key={l.id} type="button" data-pick aria-pressed={l.id === livery} aria-label={t.cars[l.id as keyof typeof t.cars]} title={t.cars[l.id as keyof typeof t.cars]} onClick={() => pick({ livery: l.id })}><CarMark l={l} /></button>)}</div></fieldset>
        <fieldset className="rivals"><legend>{t.rival}</legend><div className="list">{(["pilot", "ghost", "none"] as Rival[]).map((r) => <button key={r} type="button" data-pick disabled={r === "ghost" && !hasGhost} aria-pressed={r === rival && (r !== "ghost" || hasGhost)} onClick={() => pick({ rival: r })}>{t.rivals[r]}</button>)}</div></fieldset>
        <div className="go"><button type="button" className="start" onClick={() => start()}>{t.go}</button><button type="button" className="look" onClick={() => start(true)}>{t.watchRun}</button></div>
      </section>
    </div>
  );
}
