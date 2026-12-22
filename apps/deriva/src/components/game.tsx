"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { LOOKS } from "@/draw/palette";
import { Engine } from "@/game/engine";
import { words } from "@/lib/i18n";
import { attach, home, onDone, onNote, onPhase, onPress, pause, start, useGame } from "@/lib/store";
import { loadWorld } from "@/world/load";
import { Cover } from "./cover";
import { Hud } from "./hud";
import { Results } from "./results";
import { Touch } from "./touch";

const hasGl = () => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } };

export function Game() {
  const canvas = useRef<HTMLCanvasElement>(null), [engine, setEngine] = useState<Engine | null>(null), [error, setError] = useState<"noGl" | "failed" | null>(() => (hasGl() ? null : "noGl")), [round, setRound] = useState(0);
  const { lang, phase, paused, hour, cinema } = useGame(), t = words[lang], ink = LOOKS[hour].inks, night = LOOKS[hour].night;
  useEffect(() => { document.documentElement.lang = lang; document.title = lang === "es" ? "Deriva: derrapes en la Cuesta Caracoles" : "Deriva: sliding down Cuesta Caracoles"; }, [lang]);
  useEffect(() => {
    if (error === "noGl") return;
    let made: Engine | null = null, off = false;
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-poster");
    void Promise.all([loadWorld(), document.fonts.load(`800 100px ${face}`).catch(() => null)]).then(([w]) => {
      if (off || !canvas.current) return;
      made = new Engine(canvas.current, w, { phase: onPhase, note: onNote, done: onDone, press: onPress }); attach(made); setEngine(made);
      Object.assign(window, { engine: made });
    }).catch(() => { if (!off) setError("failed"); });
    const hide = () => { if (made) made.hidden = document.hidden; if (document.hidden) pause(true); };
    document.addEventListener("visibilitychange", hide);
    return () => { off = true; document.removeEventListener("visibilitychange", hide); attach(null); made?.dispose(); setEngine(null); };
  }, [round, error]);

  const style = { "--paper": night ? "#eef2dc" : ink.disc, "--ink": night ? "#0b1230" : ink.rockDeep, "--deep": ink.rockShade, "--hot": night ? "#f2b340" : hour === "nieve" ? "#d9472f" : "#f4592f", "--on-hot": night ? "#0b1230" : ink.disc, "--sky": ink.skyHigh, "--low": ink.skyLow, "--mid": ink.skyMid } as CSSProperties;
  return (
    <main className="game" style={style} data-phase={phase}>
      <canvas ref={canvas} className="scene" aria-label="Deriva" />
      {!engine && (
        <div className="wait"><p className="huge">DERIVA</p>{error ? <><p>{t[error]}</p>{error === "failed" && <button type="button" className="big" onClick={() => { setError(null); setRound((n) => n + 1); }}>{t.retry}</button>}</> : <p role="status">{t.loading}<i /></p>}</div>
      )}
      {engine && phase === "title" && <Cover engine={engine} />}
      {engine && (phase === "count" || phase === "run") && <><Hud engine={engine} /><Touch engine={engine} /></>}
      {engine && phase === "done" && <Results key={cinema ? "film" : "sheet"} engine={engine} />}
      {engine && paused && (
        <div className="veil"><section className="sheet pause" aria-label={t.paused}>
          <h2>{t.paused}</h2><p className="how">{t.how}</p>
          <dl>{t.keys.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="row"><button type="button" className="big" autoFocus onClick={() => pause(false)}>{t.resume}</button><button type="button" className="plain" onClick={() => start()}>{t.again}</button><button type="button" className="plain" onClick={home}>{t.leave}</button></div>
        </section></div>
      )}
    </main>
  );
}
