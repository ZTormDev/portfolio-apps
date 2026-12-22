"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { moonPosition, sunPosition } from "@/lib/astro";
import { clock, condition, longDate, moonName, num, T, type Lang } from "@/lib/i18n";
import { Renderer } from "@/lib/renderer";
import { buildScene } from "@/lib/scene";
import type { Terrain, TerrainRequest } from "@/lib/terrain.worker";
import { fetchForecast, fetchPeaks, weatherAt, type Forecast, type Peak, type Place } from "@/lib/weather";
import { drawHud, placePeaks, type Mark } from "./hud";
import { Ribbon } from "./ribbon";
import { Search } from "./search";

const Radar = dynamic(() => import("./radar"), { ssr: false });
const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/cielo";
const TAU = Math.PI * 2;
const PLAY = 1.6 * 3600; // simulated seconds per second

/** Field of view and resting pitch that leave the skyline just above the timeline. */
function lens(w: number, h: number) {
  const tanY = w > h ? Math.tan(0.4) : Math.tan(0.52);
  const horizon = w > h ? 0.27 : 0.33; // height of the horizon on screen, from the bottom
  return { tanY, tanX: (tanY * w) / h, rest: Math.atan((1 - 2 * horizon) * tanY) };
}

/** The direction worth facing: tall, jagged and distant skyline (not the hillside next door), or the sun when the land is flat. */
function bestView(t: Terrain, sunAz: number, tanX: number) {
  const n = 180;
  const column = (i: number) => Math.floor(((i % n) * t.cols) / n);
  const h = Array.from({ length: n }, (_, i) => {
    const far = Math.min(1, Math.max(0, (t.ridge[column(i)] - 1) / 5));
    const jag = Math.abs(t.horizon[column(i + 1)] - t.horizon[column(i)]);
    return far * (Math.min(0.3, t.horizon[column(i)]) + jag);
  });
  const half = Math.round((Math.atan(tanX) / TAU) * n * 0.9);
  let best = 0;
  let score = -1;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -half; k <= half; k++) s += Math.max(0, h[(i + k + n) % n]);
    if (s > score) [score, best] = [s, i];
  }
  return score / (2 * half + 1) > 0.02 ? (best / n) * Math.PI * 2 : sunAz + 0.35;
}

export default function Sky({ initialPlace, initialLang }: { initialPlace: Place; initialLang: Lang }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = T[lang];
  const [place, setPlace] = useState(initialPlace);
  const [loaded, setLoaded] = useState<{ place: Place; fc: Forecast } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [terrainFor, setTerrainFor] = useState<Place | null>(null);
  const [chosen, setChosen] = useState<number | null>(null); // moment on screen; null follows the clock
  const [now, setNow] = useState(() => Date.now());
  const [playing, setPlaying] = useState(false);
  const [searching, setSearching] = useState(false);
  const [radar, setRadar] = useState(false);
  const [fahrenheit, setFahrenheit] = useState(false);
  const [touched, setTouched] = useState(false);
  const [noGl, setNoGl] = useState(false);

  const fc = loaded?.place === place ? loaded.fc : null;
  const time = chosen ?? now;
  const w = useMemo(() => (fc ? weatherAt(fc.hours, time) : null), [fc, time]);

  const view = useRef<HTMLCanvasElement>(null);
  const hud = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const cam = useRef({ yaw: 1.6, pitch: 0.17, vy: 0, vp: 0, goal: null as null | { yaw: number; pitch: number } });
  const terrain = useRef<Terrain | null>(null);
  const peaks = useRef<Mark[]>([]);
  const live = useRef({ time, fc, place, lang });
  useEffect(() => {
    live.current = { time, fc, place, lang };
  }, [time, fc, place, lang]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchForecast(place, ctrl.signal)
      .then((f) => {
        setLoaded({ place, fc: f });
        setFailed(false);
      })
      .catch(() => !ctrl.signal.aborted && setFailed(true));
    return () => ctrl.abort();
  }, [place, attempt]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${place.name} · Cielo`;
    const u = new URLSearchParams({ lat: String(place.lat), lon: String(place.lon), n: place.name, r: place.region });
    if (lang === "en") u.set("lang", "en");
    window.history.replaceState(null, "", `?${u}`);
  }, [place, lang]);

  // one renderer for the life of the page
  useEffect(() => {
    let r: Renderer;
    try {
      r = new Renderer(view.current!);
    } catch (e) {
      console.warn(e);
      const id = requestAnimationFrame(() => setNoGl(true));
      return () => cancelAnimationFrame(id);
    }
    renderer.current = r;
    if (terrain.current) r.setTerrain(terrain.current);
    fetch("/stars.json")
      .then((x) => x.json())
      .then((s: number[]) => r.setStars(s))
      .catch(() => {});

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let prev = performance.now();
    let drift: [number, number] = [0, 0];
    let lastTime = 0;
    let flash = { at: 0, az: 0, next: 0 };
    const tick = (ts: number) => {
      frame = requestAnimationFrame(tick);
      const raw = ts - prev;
      const dt = Math.min(0.1, raw / 1000);
      prev = ts;
      const { time: at, fc: f, place: p, lang: l } = live.current;
      if (!f || document.hidden) return;
      const c = cam.current;
      if (c.goal) {
        const k = calm ? 1 : 1 - Math.exp(-dt * 2.6);
        c.yaw += ((((c.goal.yaw - c.yaw + Math.PI) % TAU) + TAU) % TAU - Math.PI) * k;
        c.pitch += (c.goal.pitch - c.pitch) * k;
      }
      c.yaw += c.vy * dt;
      c.pitch = Math.min(1.1, Math.max(-0.02, c.pitch + c.vp * dt));
      c.vy *= Math.exp(-dt * 5);
      c.vp *= Math.exp(-dt * 5);

      const hour = weatherAt(f.hours, at);
      if (process.env.NODE_ENV === "development") Object.assign(hour, (window as { __weather?: object }).__weather);
      // clouds travel with the wind: a little faster than life, and further while time is running
      const jump = lastTime ? Math.max(-3, Math.min(3, (at - lastTime) / 3600_000)) : 0;
      lastTime = at;
      const run = (hour.wind + 6) * ((calm ? 0 : (dt * 7) / 3600) + jump * 0.09);
      const to = ((hour.windDir + 180) * Math.PI) / 180;
      drift = [drift[0] - Math.sin(to) * run, drift[1] - Math.cos(to) * run];

      const height = (terrain.current?.observer ?? f.elevation + 70) / 1000;
      const scene = buildScene(p, hour, at, height, f.pm25, drift);
      if (Math.abs(jump) > 0.002) scene.settle = 0.72;
      if (hour.code >= 95 && !calm) {
        if (ts > flash.next) flash = { at: ts, az: c.yaw + (Math.random() - 0.5) * 1.2, next: ts + 2500 + Math.random() * 7000 };
        const age = (ts - flash.at) / 1000;
        scene.flash = Math.exp(-age * 7) * (0.6 + 0.4 * Math.sin(age * 60)) * scene.ambient[1] * 6;
        scene.flashDir = [Math.sin(flash.az) * 0.95, 0.3, Math.cos(flash.az) * 0.95];
      }
      const el = view.current!;
      const { tanX, tanY } = lens(el.clientWidth, el.clientHeight);
      const camera = { yaw: c.yaw, pitch: c.pitch, tanX, tanY };
      r.render(camera, scene, calm ? 0 : ts / 1000, raw);
      drawHud(hud.current!, camera, peaks.current, { sun: sunPosition(at, p.lat, p.lon), moon: moonPosition(at, p.lat, p.lon) }, T[l].cardinals, l, scene.fog);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      renderer.current = null;
      r.dispose();
    };
  }, []);

  // real terrain around the place, and the names of its mountains
  useEffect(() => {
    if (noGl) return;
    const ctrl = new AbortController();
    const worker = new Worker(new URL("../lib/terrain.worker.ts", import.meta.url), { type: "module" });
    let named: Peak[] = [];
    const label = () => {
      if (terrain.current) peaks.current = placePeaks(named, place, terrain.current);
    };
    worker.onmessage = (e: MessageEvent<Terrain>) => {
      const data = e.data.horizon ? e.data : null;
      terrain.current = data;
      renderer.current?.setTerrain(data);
      const el = view.current!;
      const sunAz = sunPosition(live.current.time, place.lat, place.lon).az;
      const { tanX, rest } = lens(el.clientWidth, el.clientHeight);
      cam.current.goal = { yaw: data ? bestView(data, sunAz, tanX) : sunAz, pitch: rest };
      label();
      setTerrainFor(place);
    };
    peaks.current = [];
    terrain.current = null;
    renderer.current?.setTerrain(null);
    const cols = Math.min(renderer.current?.maxColumns ?? 4096, window.innerWidth < 700 ? 4096 : 8192);
    worker.postMessage({ id: 1, lat: place.lat, lon: place.lon, cols } satisfies TerrainRequest);
    fetchPeaks(place, live.current.lang, ctrl.signal)
      .then((p) => {
        named = p;
        label();
      })
      .catch(() => {});
    return () => {
      ctrl.abort();
      worker.terminate();
    };
  }, [place, noGl]);

  // time travel
  const end = fc ? fc.days[fc.days.length - 1].end - 3600_000 : 0;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let prev = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(100, ts - prev);
      prev = ts;
      setChosen((o) => Math.min(end, (o ?? Date.now()) + dt * PLAY));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, end]);
  if (playing && chosen !== null && chosen >= end) {
    setPlaying(false);
    setChosen(null);
  }

  // look around
  const drag = useRef<{ x: number; y: number; t: number } | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const el = view.current!;
    const { tanX, tanY } = lens(el.clientWidth, el.clientHeight);
    const yaw = (-(e.clientX - d.x) * 2 * Math.atan(tanX)) / el.clientWidth;
    const pitch = ((e.clientY - d.y) * 2 * Math.atan(tanY)) / el.clientHeight;
    const dt = Math.max(8, e.timeStamp - d.t) / 1000;
    const c = cam.current;
    c.yaw += yaw;
    c.pitch = Math.min(1.1, Math.max(-0.02, c.pitch + pitch));
    c.vy = c.vy * 0.6 + (yaw / dt) * 0.4;
    c.vp = c.vp * 0.6 + (pitch / dt) * 0.4;
    drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    if (!touched) setTouched(true);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const k = { ArrowLeft: [-1.1, 0], ArrowRight: [1.1, 0], ArrowUp: [0, 0.6], ArrowDown: [0, -0.6] }[e.key];
    if (!k) return;
    e.preventDefault();
    cam.current.goal = null;
    if (k[0]) cam.current.vy = k[0];
    if (k[1]) cam.current.vp = k[1];
    setTouched(true);
  };

  const temp = useCallback((c: number) => `${Math.round(fahrenheit ? c * 1.8 + 32 : c)}°`, [fahrenheit]);
  const today = fc?.days.find((d) => time >= d.time && time < d.end);
  const moon = moonPosition(time, place.lat, place.lon);
  const ready = fc !== null;
  const raised = terrainFor === place;

  const rows: [string, React.ReactNode][] = [];
  if (w && fc) {
    const snowy = w.snow > w.rain;
    const amount = snowy ? `${num(lang, w.snow, 1)} cm` : `${num(lang, w.rain, 1)} mm`;
    rows.push(
      [t.feels, temp(w.feels)],
      [snowy ? t.snowfall : t.rain, `${num(lang, w.prob)} %${w.rain + w.snow > 0.05 ? `, ${amount}` : ""}`],
      [
        t.wind,
        <span key="wind" className="inline-flex items-center gap-1.5">
          <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true" style={{ transform: `rotate(${w.windDir + 180}deg)` }}>
            <path d="M6 0.5 10 11 6 8.6 2 11z" fill="currentColor" />
          </svg>
          {num(lang, w.wind)} km/h
        </span>,
      ],
      [t.humidity, `${num(lang, w.humidity)} %`],
      [t.clouds, `${num(lang, Math.max(w.low, w.mid, w.high) * 100)} %`],
      [t.uv, num(lang, w.uv)],
      [t.pressure, `${num(lang, w.pressure)} hPa`],
    );
    if (fc.aqi !== null && chosen === null) rows.push([t.air, `${fc.aqi}, ${t.aqi[[50, 100, 150, 200, 300].filter((x) => fc.aqi! > x).length]}`]);
    if (today) rows.push([t.sun, `${clock(lang, fc.timezone, today.sunrise)} – ${clock(lang, fc.timezone, today.sunset)}`]);
    rows.push([t.moon, `${moonName(lang, moon.phase)}, ${num(lang, moon.lit * 100)} %`]);
  }

  return (
    <main className="relative h-svh select-none overflow-hidden bg-night">
      <div
        role="application"
        aria-label={t.look}
        tabIndex={0}
        onKeyDown={onKey}
        className="absolute inset-0 cursor-grab touch-none -outline-offset-4 active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
          cam.current.vy = cam.current.vp = 0;
          cam.current.goal = null;
        }}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <canvas ref={view} className="absolute inset-0 size-full" />
        <canvas ref={hud} className="absolute inset-0 size-full" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_0%_0%,rgb(8_18_34/0.42),transparent_62%),radial-gradient(60%_80%_at_100%_10%,rgb(8_18_34/0.3),transparent_60%)]" />
      <div className="pointer-events-none absolute inset-0 bg-night transition-opacity duration-1000" style={{ opacity: ready ? 0 : 1 }} />

      <div className="on-sky pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-6 p-5 sm:p-8">
        <div className="min-w-0">
          <button type="button" onClick={() => setSearching(true)} className="group pointer-events-auto flex max-w-full items-center gap-3 text-left">
            <h1 className="truncate text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[34px]">{place.name}</h1>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" role="img" aria-label={t.search} className="shrink-0 opacity-80 group-hover:opacity-100">
              <circle cx="8.5" cy="8.5" r="6" />
              <path d="m13 13 5.5 5.5" />
            </svg>
          </button>
          {fc && w && (
            <>
              <p className="text-[14px] text-white/85 first-letter:uppercase sm:text-[15px]">
                {longDate(lang, fc.timezone, time)}, {clock(lang, fc.timezone, time)}
              </p>
              <p className="condensed mt-4 text-[132px] font-medium leading-[0.78] tracking-[-0.045em] sm:mt-6 sm:text-[196px]">{temp(w.temp)}</p>
              <p className="mt-5 text-[20px] font-medium sm:mt-7 sm:text-[26px]">{condition(lang, w.code)}</p>
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-5">
          <div className="pointer-events-auto flex items-center gap-4 text-[14px] font-medium">
            <button type="button" onClick={() => setRadar(true)} className="hover:underline hover:underline-offset-4">
              {t.radar}
            </button>
            <button type="button" onClick={() => setFahrenheit((f) => !f)} aria-label={fahrenheit ? t.toC : t.toF} className="hover:underline hover:underline-offset-4">
              °{fahrenheit ? "F" : "C"}
            </button>
            <button type="button" onClick={() => setLang(lang === "es" ? "en" : "es")} aria-label={lang === "es" ? "English" : "Español"} className="hover:underline hover:underline-offset-4">
              {lang === "es" ? "EN" : "ES"}
            </button>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-5 gap-y-1 text-[13px] sm:gap-y-1.5 sm:text-[14.5px]">
            {rows.map(([k, v], i) => (
              <div key={k} className={`contents ${i > 3 ? "max-sm:hidden" : ""}`}>
                <dt className="text-right text-white/85">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {fc && (
        <div className="absolute inset-x-0 bottom-0 bg-night/45">
          <div className="flex h-[104px] sm:h-[132px]">
            <div className="flex w-14 shrink-0 flex-col sm:w-20">
              <button type="button" aria-label={playing ? t.pause : t.play} onClick={() => setPlaying((p) => !p)} className="grid flex-1 place-items-center bg-white text-night hover:bg-[#ffd9a0]">
                <svg width="20" height="20" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
                  {playing ? <path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" /> : <path d="M2.5 0.5 13 7 2.5 13.5z" />}
                </svg>
              </button>
              <button
                type="button"
                disabled={chosen === null}
                onClick={() => {
                  setPlaying(false);
                  setChosen(null);
                }}
                className="h-9 text-[13px] font-semibold enabled:hover:bg-white/20 disabled:opacity-50"
              >
                {t.now}
              </button>
            </div>
            <Ribbon
              fc={fc}
              place={place}
              time={time}
              lang={lang}
              t={t}
              temp={temp}
              onScrub={(x) => {
                setPlaying(false);
                setChosen(x);
              }}
            />
          </div>
          <footer className="flex justify-between gap-4 px-3 py-1.5 text-[11.5px] text-white/75">
            <a href="https://ztormdev.vercel.app" className="hover:text-white">
              Sebastián Soto
            </a>
            <span className="flex gap-4">
              <span className="max-sm:hidden">{t.credits}</span>
              <a href={REPO} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                {t.code}
              </a>
            </span>
          </footer>
        </div>
      )}

      {!ready && (
        <div className="absolute inset-0 grid place-items-center text-[15px]" role="status">
          {failed ? (
            <div className="text-center">
              <p>{t.error}</p>
              <button type="button" onClick={() => setAttempt((a) => a + 1)} className="mt-4 bg-white px-4 py-2 font-semibold text-night">
                {t.retry}
              </button>
            </div>
          ) : (
            <span className="sr-only">{t.loading}</span>
          )}
        </div>
      )}
      {noGl && <p className="absolute inset-x-6 top-1/2 text-center text-[15px]">{t.noGl}</p>}
      {ready && !noGl && (!raised || !touched) && (
        <p className="on-sky pointer-events-none absolute bottom-[176px] left-1/2 -translate-x-1/2 text-[13px] font-medium text-white/85 sm:bottom-[206px]">{raised ? t.look : `${t.loading}…`}</p>
      )}

      {searching && (
        <Search
          t={t}
          lang={lang}
          onClose={() => setSearching(false)}
          onPick={(p) => {
            setPlace(p);
            setSearching(false);
            setPlaying(false);
            setChosen(null);
          }}
        />
      )}
      {radar && fc && <Radar place={place} timezone={fc.timezone} t={t} lang={lang} onClose={() => setRadar(false)} />}
    </main>
  );
}
