"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { ago, dateTime, num, placeName, T, tnt, type Lang } from "@/lib/i18n";
import { depthClass, DEPTHS, energy, fetchDay, fetchMonth, merge, type DepthKey, type Quake } from "@/lib/quakes";
import { Detail } from "./detail";
import { Drum } from "./drum";
import { Gutenberg } from "./gutenberg";
import QuakeMap, { type Mode } from "./map";

const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/sismo";
const MONTH = 30 * 86400_000;
const SPEEDS = [6, 24, 72]; // simulated hours per second
const MIN_MAGS = [2.5, 4, 5, 6];
const PAGE = 60;
const GutenbergMemo = memo(Gutenberg);

export default function Monitor({ initialLang, initialId }: { initialLang: Lang; initialId: string | null }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = T[lang];
  const [quakes, setQuakes] = useState<Quake[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const [mode, setMode] = useState<Mode>("columns");
  const [plates, setPlates] = useState(true);
  const [globe, setGlobe] = useState(true);
  const [minMag, setMinMag] = useState(2.5);
  const [depths, setDepths] = useState<Record<DepthKey, boolean>>({ shallow: true, intermediate: true, deep: true });
  const [sort, setSort] = useState<"recent" | "strongest">("recent");
  const [shown, setShown] = useState(PAGE);
  const [id, setId] = useState<string | null>(initialId);
  const [cursor, setCursor] = useState<number | null>(null); // null follows the present
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(24);
  const [notice, setNotice] = useState<Quake | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchMonth(ctrl.signal)
      .then((q) => {
        setQuakes(q);
        setNow(Date.now());
        setState("ready");
      })
      .catch(() => !ctrl.signal.aborted && setState("error"));
    return () => ctrl.abort();
  }, [attempt]);

  // the USGS feed refreshes every minute
  useEffect(() => {
    if (state !== "ready") return;
    const timer = setInterval(() => {
      setNow(Date.now());
      fetchDay()
        .then((incoming) => {
          const { all, fresh } = merge(quakes, incoming);
          setQuakes(all);
          if (fresh.length) setNotice(fresh.reduce((a, b) => (b.mag > a.mag ? b : a)));
        })
        .catch(() => {});
    }, 60_000);
    return () => clearInterval(timer);
  }, [state, quakes]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 12_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const start = now - MONTH;
  const until = cursor ?? now;

  // replay clock
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let prev = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(100, ts - prev);
      prev = ts;
      setCursor((c) => Math.min(now, (c ?? start) + dt * speed * 3600));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, now, start]);
  if (playing && cursor !== null && cursor >= now) {
    setPlaying(false);
    setCursor(null);
  }

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "es" ? "Sismo: monitor sísmico global" : "Sismo: global seismic monitor";
    const url = new URL(window.location.href);
    if (lang === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    if (id) url.searchParams.set("id", id);
    else url.searchParams.delete("id");
    window.history.replaceState(null, "", url);
  }, [lang, id]);

  const filtered = useMemo(
    () => quakes.filter((q) => q.time >= start && q.mag >= minMag && depths[depthClass(q.depth).key]),
    [quakes, start, minMag, depths],
  );
  // number of filtered events up to the cursor; stable between frames when nothing new appears
  const count = useMemo(() => {
    let lo = 0;
    let hi = filtered.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (filtered[mid].time <= until) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }, [filtered, until]);
  // the panels may lag a frame or two behind the map while the replay runs
  const settled = useDeferredValue(count);
  const visible = useMemo(() => filtered.slice(0, settled), [filtered, settled]);
  const stats = useMemo(
    () => ({
      strong: visible.filter((q) => q.mag >= 5).length,
      max: visible.reduce<Quake | null>((m, q) => (!m || q.mag > m.mag ? q : m), null),
      joules: visible.reduce((s, q) => s + energy(q.mag), 0),
    }),
    [visible],
  );
  const listed = useMemo(() => (sort === "recent" ? [...visible].reverse() : [...visible].sort((a, b) => b.mag - a.mag)), [visible, sort]);
  const selected = useMemo(() => quakes.find((q) => q.id === id) ?? null, [quakes, id]);

  const label = useCallback((q: Quake) => ({ title: `M ${num(lang, q.mag, 1)} · ${placeName(lang, q.place)}`, sub: `${dateTime(lang, q.time)} · ${num(lang, q.depth)} km` }), [lang]);
  const pick = useCallback((q: Quake) => setId(q.id), []);
  const togglePlay = () => {
    if (!playing && (cursor === null || cursor >= now)) setCursor(start);
    setPlaying((p) => !p);
  };

  return (
    <main className="station bg-sheet">
      <header className="a-head flex items-start justify-between px-5 pb-4 pt-5">
        <div>
          <h1 className="wide text-[40px] font-bold leading-[0.8] tracking-[-0.05em]">Sismo</h1>
          <p className="mt-3 text-[13px] text-soft">{t.tagline}</p>
        </div>
        <div className="flex text-[12px] font-semibold">
          {(["es", "en"] as const).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={`px-2 py-1 uppercase ${lang === l ? "bg-ink text-sheet" : "text-soft hover:text-ink"}`}>
              {l}
            </button>
          ))}
        </div>
      </header>

      <section className="a-map relative min-w-0 overflow-hidden bg-paper">
        <QuakeMap
          quakes={filtered}
          origin={quakes[0]?.time ?? 0}
          until={until}
          playing={playing}
          mode={mode}
          plates={plates}
          globe={globe}
          lang={lang}
          selected={selected}
          onSelect={setId}
          label={label}
        />

        <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-2 pr-3 text-[12.5px] font-medium sm:left-4 sm:top-4">
          <Segmented value={mode} onChange={setMode} options={[["columns", t.columns], ["points", t.points], ["density", t.density]]} />
          <Segmented value={globe ? "globe" : "flat"} onChange={(v) => setGlobe(v === "globe")} options={[["globe", t.globe], ["flat", t.flat]]} />
          <button type="button" aria-pressed={plates} onClick={() => setPlates((p) => !p)} className={`px-3 py-1.5 ${plates ? "bg-ink text-sheet" : "bg-sheet text-soft hover:text-ink"}`}>
            {t.plates}
          </button>
        </div>

        {notice && (
          <button
            type="button"
            onClick={() => {
              setId(notice.id);
              setNotice(null);
            }}
            className="notice absolute left-1/2 top-0 z-20 -translate-x-1/2 bg-red px-4 py-2 text-[13px] font-semibold text-white"
          >
            {t.newQuake}: {label(notice).title}
          </button>
        )}
        {selected && <Detail q={selected} all={quakes} now={now} t={t} lang={lang} onClose={() => setId(null)} />}
        {state !== "ready" && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-paper/80">
            <div className="text-center text-[14px]" role="status">
              {state === "loading" ? (
                <>
                  <svg width="220" height="48" viewBox="0 0 220 48" className="mx-auto" aria-hidden="true">
                    <path d="M0 24h70l6-8 7 26 9-40 9 34 7-18 6 6h106" fill="none" stroke="#e8391a" strokeWidth="2" pathLength="1" strokeDasharray="0.35 0.65">
                      <animate attributeName="stroke-dashoffset" from="1" to="0" dur="1.6s" repeatCount="indefinite" />
                    </path>
                  </svg>
                  {t.loading}
                </>
              ) : (
                <>
                  <p>{t.error}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setState("loading");
                      setAttempt((a) => a + 1);
                    }}
                    className="mt-3 bg-ink px-4 py-2 font-semibold text-sheet"
                  >
                    {t.retry}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="a-drum flex min-w-0 border-t border-ink bg-sheet" aria-label={t.drum}>
        <div className="flex w-[116px] shrink-0 flex-col justify-between border-r border-rule p-3 sm:w-[164px]">
          <div>
            <p className={`text-[12px] font-semibold ${cursor === null ? "text-red" : "text-soft"}`}>{cursor === null ? t.live : t.replay}</p>
            <p className="wide text-[14px] font-semibold leading-tight sm:text-[16px]">{dateTime(lang, until)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={togglePlay} aria-label={playing ? t.pause : t.play} className="grid h-9 w-11 place-items-center bg-red text-white hover:bg-ink">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
                {playing ? <path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" /> : <path d="M2 0.5 13 7 2 13.5z" />}
              </svg>
            </button>
            {cursor !== null && (
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setCursor(null);
                }}
                className="h-9 px-2 text-[12px] font-semibold hover:bg-paper"
              >
                {t.now}
              </button>
            )}
          </div>
          <div className="flex items-baseline gap-1 text-[11.5px] text-soft">
            {SPEEDS.map((s) => (
              <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} className={`px-1 ${speed === s ? "bg-ink text-sheet" : "hover:text-ink"}`}>
                {s}
              </button>
            ))}
            <span className="hidden sm:inline">{t.speed}</span>
          </div>
        </div>
        <Drum
          quakes={filtered}
          start={start}
          end={now}
          cursor={until}
          lang={lang}
          t={t}
          selected={selected}
          onScrub={(time) => {
            setPlaying(false);
            setCursor(time >= now - 3600_000 ? null : time);
          }}
        />
      </section>

      <div className="a-side flex min-h-0 flex-col border-ink lg:overflow-y-auto">
        <section className="border-t border-rule px-5 py-4">
          <p className="wide text-[64px] font-bold leading-[0.8] tracking-[-0.055em]">{num(lang, count)}</p>
          <p className="mt-2.5 text-[13px] text-soft">
            {t.events} · {t.period.split(" · ")[0].toLowerCase()}
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-[12px] leading-tight text-soft">
            <Stat value={num(lang, stats.strong)} label={t.strong} />
            <Stat value={stats.max ? num(lang, stats.max.mag, 1) : "–"} label={t.largest} onClick={stats.max ? () => setId(stats.max!.id) : undefined} />
            <Stat value={tnt(lang, stats.joules)} label={`${t.energy} (${t.tnt.replace(/^(de|of) /, "")})`} />
          </dl>
        </section>

        <section className="space-y-3 border-t border-rule px-5 py-4 text-[12.5px]" aria-label={t.filters}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-soft">{t.minMag}</span>
            <div className="flex">
              {MIN_MAGS.map((m) => (
                <button key={m} type="button" aria-pressed={minMag === m} onClick={() => setMinMag(m)} className={`px-2.5 py-1 font-semibold ${minMag === m ? "bg-ink text-sheet" : "text-soft hover:text-ink"}`}>
                  {num(lang, m, m % 1 ? 1 : 0)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {DEPTHS.map((d, i) => (
              <button
                key={d.key}
                type="button"
                aria-pressed={depths[d.key]}
                onClick={() => setDepths((x) => ({ ...x, [d.key]: !x[d.key] }))}
                className={`border-t-4 pt-1.5 text-left leading-tight ${depths[d.key] ? "" : "opacity-35"}`}
                style={{ borderColor: d.color }}
              >
                <span className="block font-semibold">{t[d.key]}</span>
                <span className="narrow text-soft">{["0–70", "70–300", "300–700"][i]} km</span>
              </button>
            ))}
          </div>
        </section>

        <GutenbergMemo quakes={visible} t={t} lang={lang} />

        <section className="border-t border-rule">
          <div className="sticky top-0 z-10 flex items-baseline justify-between border-b border-rule bg-sheet px-5 py-3">
            <h2 className="text-[13px] font-semibold">{t.list}</h2>
            <div className="flex gap-3 text-[12.5px]">
              {(["recent", "strongest"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className={sort === s ? "font-semibold underline decoration-red decoration-2 underline-offset-4" : "text-soft hover:text-ink"}>
                  {t[s]}
                </button>
              ))}
            </div>
          </div>
          {listed.length === 0 && state === "ready" && <p className="px-5 py-6 text-[13px] text-soft">{t.empty}</p>}
          <ul>
            {listed.slice(0, shown).map((q) => (
              <Row key={q.id} q={q} on={id === q.id} lang={lang} now={now} onPick={pick} />
            ))}
          </ul>
          {listed.length > shown && (
            <button type="button" onClick={() => setShown((s) => s + PAGE * 2)} className="w-full py-3 text-[12.5px] font-semibold hover:bg-paper">
              + {num(lang, Math.min(PAGE * 2, listed.length - shown))}
            </button>
          )}
        </section>
        <footer className="mt-auto flex justify-between gap-3 border-t border-rule px-5 py-3 text-[11.5px] text-soft">
          <a href="https://ztormdev.vercel.app" className="hover:text-ink">
            Sebastián Soto
          </a>
          <span className="flex gap-3">
            <a href="https://earthquake.usgs.gov" target="_blank" rel="noopener noreferrer" className="hover:text-ink">
              {t.data}: USGS
            </a>
            <a href={REPO} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
              {t.code}
            </a>
          </span>
        </footer>
      </div>
    </main>
  );
}

const Row = memo(function Row({ q, on, lang, now, onPick }: { q: Quake; on: boolean; lang: Lang; now: number; onPick: (q: Quake) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(q)}
        className={`grid w-full grid-cols-[46px_1fr] items-center gap-3 border-b border-rule/70 px-5 py-2 text-left ${on ? "bg-ink text-sheet" : "hover:bg-paper"}`}
      >
        <span className="wide text-[21px] font-bold leading-none tracking-[-0.03em]" style={{ color: on ? undefined : depthClass(q.depth).color }}>
          {num(lang, q.mag, 1)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium">{placeName(lang, q.place)}</span>
          <span className="block text-[11.5px] opacity-65">
            {ago(lang, q.time, now)} · {num(lang, q.depth)} km
          </span>
        </span>
      </button>
    </li>
  );
});

function Stat({ value, label, onClick }: { value: string; label: string; onClick?: () => void }) {
  return (
    <div>
      <dd className="wide text-[20px] font-bold leading-none tracking-[-0.03em] text-ink">
        {onClick ? (
          <button type="button" onClick={onClick} className="underline decoration-red decoration-2 underline-offset-4">
            {value}
          </button>
        ) : (
          value
        )}
      </dd>
      <dt className="mt-1.5">{label}</dt>
    </div>
  );
}

function Segmented<V extends string>({ value, onChange, options }: { value: V; onChange: (v: V) => void; options: [V, string][] }) {
  return (
    <div className="flex bg-sheet">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`px-3 py-1.5 ${value === v ? "bg-ink text-sheet" : "text-soft hover:text-ink"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}
