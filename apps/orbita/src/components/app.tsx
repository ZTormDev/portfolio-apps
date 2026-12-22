"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { compass, predictPasses, satrecOf, satState, type Observer, type Pass } from "@/lib/astro";
import { CATEGORIES, CATEGORY_COLORS, loadCatalog, type Category, type SatMeta } from "@/lib/catalog";
import { T, type Copy, type Lang } from "@/lib/i18n";
import { clockState, resetToNow, setWarp, simNow, simOffset, startWorker, subscribeClock, togglePause } from "@/lib/sim";

const Scene = dynamic(() => import("./scene"), { ssr: false });

const SANTIAGO: Observer = { name: "Santiago", lat: -33.4489, lon: -70.6693 };
const ISS = 25544;
const WARPS = [1, 10, 60, 300];
const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/orbita";

type Status = { kind: "loading"; loaded: number; total: number } | { kind: "parsing" } | { kind: "ready" } | { kind: "error" };

const nf = (lang: Lang, d = 0) => new Intl.NumberFormat(lang === "es" ? "es-CL" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

const noopSubscribe = () => () => {};

/** Re-renders the caller every `ms` milliseconds (for live readouts). */
function useTicker(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export function App() {
  const params = useSearchParams();
  const [lang, setLang] = useState<Lang>(params.get("lang") === "en" ? "en" : "es");
  const t = T[lang];
  const [status, setStatus] = useState<Status>({ kind: "loading", loaded: 0, total: 0 });
  const [meta, setMeta] = useState<SatMeta[]>([]);
  const [visible, setVisible] = useState<Record<Category, boolean>>(() => Object.fromEntries(CATEGORIES.map((c) => [c, true])) as Record<Category, boolean>);
  const [selected, setSelected] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [observer, setObserver] = useState<Observer>(SANTIAGO);
  const [layersOpen, setLayersOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const wantedSat = Number(params.get("sat")) || ISS;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "es" ? "Órbita — Satélites en tiempo real" : "Órbita — Satellites in real time";
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    loadCatalog((loaded, total) => !cancelled && setStatus({ kind: "loading", loaded, total }))
      .then(({ text }) => {
        if (cancelled) return;
        setStatus({ kind: "parsing" });
        startWorker(text, (m) => {
          setMeta(m);
          const i = m.findIndex((s) => s.norad === wantedSat);
          setSelected(i >= 0 ? i : m.findIndex((s) => s.norad === ISS));
          setStatus({ kind: "ready" });
        });
      })
      .catch(() => !cancelled && setStatus({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, [attempt, wantedSat]);

  // keep ?sat= and ?lang= in the URL so a view can be shared
  useEffect(() => {
    if (selected === null || !meta[selected]) return;
    const url = new URL(window.location.href);
    url.searchParams.set("sat", String(meta[selected].norad));
    if (lang === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    window.history.replaceState(null, "", url);
  }, [selected, meta, lang]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(CATEGORIES.map((k) => [k, 0])) as Record<Category, number>;
    for (const m of meta) c[m.cat]++;
    return c;
  }, [meta]);

  const select = useCallback((i: number | null, andFollow = false) => {
    setSelected(i);
    setFollow(andFollow);
  }, []);
  const onScenePick = useCallback((i: number | null) => select(i, false), [select]);
  const onDrag = useCallback(() => setFollow(false), []);

  return (
    <main className="relative h-svh w-full overflow-hidden bg-[#020306] font-sans text-white selection:bg-[#ff5b2e]">
      <div className="absolute inset-0">
        <Scene ready={status.kind === "ready"} visible={visible} selected={selected} onSelect={onScenePick} follow={follow} onDrag={onDrag} observer={observer} />
      </div>

      {/* vignette so panels read over the globe */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,.55))]" />

      <Hud t={t} lang={lang} total={meta.length} />

      <div className="absolute right-3 top-3 flex items-center gap-2 md:right-5 md:top-5">
        <button
          type="button"
          onClick={() => setLayersOpen((o) => !o)}
          className="border border-white/15 bg-black/60 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] md:hidden"
        >
          {t.layers}
        </button>
        <div className="flex border border-white/15 bg-black/60 font-mono text-[11px]">
          {(["es", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={`px-2.5 py-1.5 uppercase tracking-[0.14em] ${lang === l ? "bg-white text-black" : "text-white/60 hover:text-white"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {status.kind === "ready" && (
        <>
          <CatalogPanel
            t={t}
            lang={lang}
            meta={meta}
            counts={counts}
            visible={visible}
            setVisible={setVisible}
            onPick={(i) => {
              select(i, true);
              setLayersOpen(false);
            }}
            open={layersOpen}
          />
          {selected !== null && meta[selected] && (
            <SatPanel
              key={meta[selected].norad}
              t={t}
              lang={lang}
              meta={meta[selected]}
              follow={follow}
              setFollow={setFollow}
              onClose={() => select(null)}
              observer={observer}
              setObserver={setObserver}
            />
          )}
          <TimeBar t={t} lang={lang} />
        </>
      )}

      {status.kind !== "ready" && <Loader t={t} lang={lang} status={status} onRetry={() => setAttempt((a) => a + 1)} />}

      <footer className="absolute bottom-3 left-3 hidden font-mono text-[10px] leading-relaxed text-white/40 md:bottom-5 md:left-5 md:block">
        <p className="max-w-[16rem]">{t.hint}</p>
        <p className="mt-1.5">
          {t.data}:{" "}
          <a className="text-white/70 hover:text-white" href="https://celestrak.org" target="_blank" rel="noopener noreferrer">
            CelesTrak
          </a>{" "}
          · {t.madeBy}{" "}
          <a className="text-white/70 hover:text-white" href="https://ztormdev.vercel.app" target="_blank" rel="noopener noreferrer">
            Sebastián Soto
          </a>{" "}
          ·{" "}
          <a className="text-white/70 hover:text-white" href={REPO} target="_blank" rel="noopener noreferrer">
            {t.code} ↗
          </a>
        </p>
      </footer>
    </main>
  );
}

/* --------------------------------- HUD --------------------------------- */

function Hud({ t, lang, total }: { t: Copy; lang: Lang; total: number }) {
  useTicker(250);
  const clock = useSyncExternalStore(subscribeClock, clockState, clockState);
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false); // the clock only exists in the browser
  const d = new Date(simNow());
  const live = !clock.paused && clock.warp === 1 && Math.abs(simOffset()) < 5000;
  const time = mounted ? d.toISOString().slice(11, 19) : "--:--:--";
  const date = !mounted ? "" : d.toLocaleDateString(lang === "es" ? "es-CL" : "en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <header className="pointer-events-none absolute left-3 top-3 md:left-5 md:top-5">
      <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.32em] text-white/70">
        <span className="inline-block size-1.5 bg-[#ff5b2e]" />
        ÓRBITA
      </p>
      <p className="mt-2 font-mono text-3xl tabular-nums tracking-tight md:text-[2.6rem] md:leading-none">
        {time}
        <span className="ml-2 align-top text-xs text-white/50">UTC</span>
      </p>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">
        {date} ·{" "}
        <span className={live ? "text-[#7be495]" : "text-[#ffcf5a]"}>
          {live ? `● ${t.live}` : `${t.sim} ${clock.paused ? "II" : `×${clock.warp}`}`}
        </span>
      </p>
      {total > 0 && (
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">
          <span className="text-white">{nf(lang).format(total)}</span> {t.tracking}
        </p>
      )}
    </header>
  );
}

/* ------------------------------- Catalog ------------------------------- */

function CatalogPanel({
  t,
  lang,
  meta,
  counts,
  visible,
  setVisible,
  onPick,
  open,
}: {
  t: Copy;
  lang: Lang;
  meta: SatMeta[];
  counts: Record<Category, number>;
  visible: Record<Category, boolean>;
  setVisible: React.Dispatch<React.SetStateAction<Record<Category, boolean>>>;
  onPick: (i: number) => void;
  open: boolean;
}) {
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const s = q.trim().toUpperCase();
    if (s.length < 2) return [];
    const out: number[] = [];
    for (let i = 0; i < meta.length && out.length < 8; i++) {
      if (meta[i].name.includes(s) || String(meta[i].norad) === s) out.push(i);
    }
    return out;
  }, [q, meta]);

  return (
    <aside
      className={`absolute left-3 right-3 top-[176px] z-20 border border-white/10 bg-black/70 backdrop-blur-md md:right-auto md:left-5 md:top-[172px] md:block md:w-[264px] ${
        open ? "block" : "hidden"
      }`}
    >
      <div className="relative border-b border-white/10">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.search}
          className="w-full bg-transparent px-3 py-2.5 font-mono text-xs uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-white/35 focus:outline-none"
        />
        {results.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-20 border border-white/10 bg-black/95">
            {results.map((i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(i);
                    setQ("");
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left font-mono text-[11px] hover:bg-white/10"
                >
                  <span className="size-1.5 shrink-0" style={{ background: CATEGORY_COLORS[meta[i].cat] }} />
                  <span className="truncate">{meta[i].name}</span>
                  <span className="ml-auto text-white/40">{meta[i].norad}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ul className="py-1.5">
        {CATEGORIES.map((c) => (
          <li key={c}>
            <button
              type="button"
              aria-pressed={visible[c]}
              onClick={() => setVisible((v) => ({ ...v, [c]: !v[c] }))}
              className={`flex w-full items-center gap-2.5 px-3 py-[7px] text-left text-[13px] transition-opacity hover:bg-white/5 ${visible[c] ? "" : "opacity-40"}`}
            >
              <span
                className="size-2.5 shrink-0 border"
                style={{ borderColor: CATEGORY_COLORS[c], background: visible[c] ? CATEGORY_COLORS[c] : "transparent" }}
              />
              {t.cats[c]}
              <span className="ml-auto font-mono text-[11px] tabular-nums text-white/45">{nf(lang).format(counts[c])}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/* --------------------------- Satellite panel --------------------------- */

function SatPanel({
  t,
  lang,
  meta,
  follow,
  setFollow,
  onClose,
  observer,
  setObserver,
}: {
  t: Copy;
  lang: Lang;
  meta: SatMeta;
  follow: boolean;
  setFollow: (f: boolean) => void;
  onClose: () => void;
  observer: Observer;
  setObserver: (o: Observer) => void;
}) {
  useTicker(100);
  const rec = satrecOf(meta);
  const st = satState(rec, new Date(simNow()));
  const f0 = nf(lang);
  const f2 = nf(lang, 2);

  const rows: [string, string][] = st
    ? [
        [t.altitude, `${f0.format(st.altKm)} km`],
        [t.speed, `${f2.format(st.speedKms)} km/s`],
        [t.lat, `${f2.format(Math.abs(st.lat))}° ${st.lat >= 0 ? "N" : "S"}`],
        [t.lon, `${f2.format(Math.abs(st.lon))}° ${st.lon >= 0 ? "E" : lang === "es" ? "O" : "W"}`],
        [t.period, `${nf(lang, 1).format(meta.periodMin)} ${t.min}`],
        [t.incl, `${f2.format(meta.inclDeg)}°`],
        [t.apogee, `${f0.format(meta.apogeeKm)} km`],
        [t.perigee, `${f0.format(meta.perigeeKm)} km`],
      ]
    : [];

  return (
    <aside className="absolute inset-x-0 bottom-0 z-10 max-h-[52svh] overflow-y-auto border-t border-white/10 bg-black/80 backdrop-blur-md md:inset-x-auto md:bottom-auto md:right-5 md:top-[64px] md:max-h-[calc(100svh-150px)] md:w-[340px] md:border">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
            <span className="size-1.5" style={{ background: CATEGORY_COLORS[meta.cat] }} />
            {t.cats[meta.cat]} · NORAD {meta.norad}
          </p>
          <h2 className="mt-1.5 truncate text-2xl font-semibold tracking-[-0.03em]">{meta.name}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="-mr-1 -mt-1 p-1 font-mono text-white/50 hover:text-white">
          ✕
        </button>
      </div>

      {st && (
        <>
          <dl className="grid grid-cols-2">
            {rows.map(([k, v], i) => (
              <div key={k} className={`border-b border-white/10 px-4 py-2.5 ${i % 2 === 0 ? "border-r" : ""}`}>
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/45">{k}</dt>
                <dd className="mt-0.5 font-mono text-[15px] tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
              <span className={`size-2 rounded-full ${st.sunlit ? "bg-[#ffcf5a] shadow-[0_0_10px_#ffcf5a]" : "bg-white/25"}`} />
              {st.sunlit ? t.sunlit : t.eclipse}
            </span>
            <button
              type="button"
              aria-pressed={follow}
              onClick={() => setFollow(!follow)}
              className={`border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.14em] ${
                follow ? "border-[#ff5b2e] bg-[#ff5b2e] text-black" : "border-white/20 text-white/80 hover:border-white/50"
              }`}
            >
              {follow ? t.following : t.follow}
            </button>
          </div>
        </>
      )}

      <Passes t={t} lang={lang} meta={meta} observer={observer} setObserver={setObserver} />
    </aside>
  );
}

function Passes({
  t,
  lang,
  meta,
  observer,
  setObserver,
}: {
  t: Copy;
  lang: Lang;
  meta: SatMeta;
  observer: Observer;
  setObserver: (o: Observer) => void;
}) {
  // recompute when the sim clock moves on (every 30 s wall time, or on warp/reset)
  const [from, setFrom] = useState(() => simNow());
  useEffect(() => {
    const refresh = () => setFrom(simNow());
    const id = setInterval(refresh, 30_000);
    const unsub = subscribeClock(refresh);
    return () => {
      clearInterval(id);
      unsub();
    };
  }, []);
  const passes = useMemo<Pass[]>(() => predictPasses(satrecOf(meta), observer, new Date(from)), [meta, observer, from]);
  const [editing, setEditing] = useState(false);

  const locale = lang === "es" ? "es-CL" : "en-US";
  const dayLabel = (d: Date) => {
    const today = new Date(from);
    const diff = Math.floor((d.setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 864e5);
    return diff === 0 ? t.today : diff === 1 ? t.tomorrow : new Date(d).toLocaleDateString(locale, { weekday: "short", day: "numeric" });
  };

  return (
    <section className="p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/45">
          {t.passes} <span className="text-white">{observer.name}</span>
        </h3>
        <button type="button" onClick={() => setEditing((e) => !e)} className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff5b2e] hover:underline">
          {t.change}
        </button>
      </div>
      {editing && (
        <CityPicker
          t={t}
          lang={lang}
          onPick={(o) => {
            setObserver(o);
            setEditing(false);
          }}
        />
      )}
      {passes.length === 0 ? (
        <p className="mt-3 text-sm text-white/50">{t.noPasses}</p>
      ) : (
        <ol className="mt-3 space-y-px">
          {passes.map((p) => (
            <li key={p.start.getTime()} className="grid grid-cols-[1fr_auto] items-center gap-x-3 bg-white/[0.04] px-3 py-2">
              <div className="min-w-0">
                <p className="font-mono text-[13px] tabular-nums">
                  <span className="text-white/50">{dayLabel(new Date(p.start))}</span>{" "}
                  {p.start.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
                  <span className="text-white/35"> · {Math.max(1, Math.round((p.end.getTime() - p.start.getTime()) / 60000))} {t.min}</span>
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-white/45">
                  {compass(p.startAz, lang)} → {compass(p.endAz, lang)}
                  {p.visible && <span className="ml-2 bg-[#ffcf5a] px-1.5 py-px text-[10px] uppercase tracking-wider text-black">{t.visible}</span>}
                </p>
              </div>
              <ElevationGauge el={p.maxEl} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Small arc showing the maximum elevation of a pass. */
function ElevationGauge({ el }: { el: number }) {
  const a = (Math.min(90, el) / 90) * (Math.PI / 2);
  const x = 4 + 28 * Math.cos(Math.PI - a) + 28;
  const y = 32 - 28 * Math.sin(a);
  return (
    <div className="flex items-center gap-2">
      <svg width="40" height="34" viewBox="0 0 64 36" aria-hidden="true">
        <path d="M4 32 A28 28 0 0 1 60 32" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="2" />
        <line x1="32" y1="32" x2={x} y2={y} stroke="#ff5b2e" strokeWidth="2" />
        <circle cx={x} cy={y} r="3" fill="#ff5b2e" />
      </svg>
      <span className="w-8 text-right font-mono text-sm tabular-nums">{Math.round(el)}°</span>
    </div>
  );
}

function CityPicker({ t, lang, onPick }: { t: Copy; lang: Lang; onPick: (o: Observer) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: number; name: string; country?: string; admin1?: string; latitude: number; longitude: number }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=${lang}`,
          { signal: ctrl.signal },
        );
        const j = await r.json();
        setResults(j.results ?? []);
      } catch {
        /* aborted or offline */
      }
    }, 250);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [q, lang]);

  return (
    <div className="mt-3 border border-white/15">
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.cityPlaceholder}
        className="w-full bg-transparent px-3 py-2 text-sm placeholder:text-white/35 focus:outline-none"
      />
      <button
        type="button"
        onClick={() =>
          navigator.geolocation?.getCurrentPosition((p) =>
            onPick({ name: lang === "es" ? "tu ubicación" : "your location", lat: p.coords.latitude, lon: p.coords.longitude }),
          )
        }
        className="block w-full border-t border-white/10 px-3 py-2 text-left font-mono text-[11px] uppercase tracking-[0.12em] text-[#ff5b2e] hover:bg-white/5"
      >
        ⌖ {t.myLocation}
      </button>
      {q.trim().length >= 2 &&
        results.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onPick({ name: r.name, lat: r.latitude, lon: r.longitude })}
            className="block w-full border-t border-white/10 px-3 py-2 text-left text-sm hover:bg-white/5"
          >
            {r.name}
            <span className="text-white/45">{[r.admin1, r.country].filter(Boolean).join(", ") ? ` · ${[r.admin1, r.country].filter(Boolean).join(", ")}` : ""}</span>
          </button>
        ))}
    </div>
  );
}

/* ------------------------------- Time bar ------------------------------ */

function TimeBar({ t, lang }: { t: Copy; lang: Lang }) {
  const clock = useSyncExternalStore(subscribeClock, clockState, clockState);
  return (
    <div className="absolute left-3 top-[132px] z-10 flex items-stretch md:left-1/2 md:top-auto md:-translate-x-1/2 border border-white/10 bg-black/70 font-mono text-[11px] backdrop-blur-md md:bottom-5">
      <button
        type="button"
        onClick={togglePause}
        aria-label={clock.paused ? t.play : t.pause}
        className="w-10 border-r border-white/10 text-base hover:bg-white/10"
      >
        {clock.paused ? "▶" : "❚❚"}
      </button>
      {WARPS.map((w) => (
        <button
          key={w}
          type="button"
          aria-pressed={!clock.paused && clock.warp === w}
          onClick={() => setWarp(w)}
          className={`px-3 py-2 tabular-nums tracking-wider ${!clock.paused && clock.warp === w ? "bg-white text-black" : "text-white/70 hover:bg-white/10"}`}
        >
          ×{nf(lang).format(w)}
        </button>
      ))}
      <button type="button" onClick={resetToNow} className="border-l border-white/10 px-3 py-2 uppercase tracking-[0.14em] text-[#ff5b2e] hover:bg-white/10">
        {t.now}
      </button>
    </div>
  );
}

/* -------------------------------- Loader ------------------------------- */

function Loader({ t, lang, status, onRetry }: { t: Copy; lang: Lang; status: Status; onRetry: () => void }) {
  const mb = (b: number) => nf(lang, 1).format(b / 1_048_576);
  return (
    <div className="absolute inset-x-0 bottom-16 z-20 mx-auto w-[min(420px,calc(100%-2rem))] font-mono text-[11px] uppercase tracking-[0.16em] text-white/70">
      {status.kind === "error" ? (
        <div className="border border-white/15 bg-black/80 p-4 normal-case tracking-normal">
          <p className="text-sm text-white">{t.error}</p>
          <button type="button" onClick={onRetry} className="mt-3 border border-white/30 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] hover:bg-white hover:text-black">
            {t.retry}
          </button>
        </div>
      ) : (
        <>
          <div className="flex justify-between">
            <span>{status.kind === "parsing" ? t.parsing : t.loading}</span>
            {status.kind === "loading" && status.loaded > 0 && (
              <span className="tabular-nums text-white">
                {mb(status.loaded)}
                {status.total ? ` / ${mb(status.total)}` : ""} MB
              </span>
            )}
          </div>
          <div className="mt-2 h-px overflow-hidden bg-white/15">
            <div
              className={`h-full bg-[#ff5b2e] ${status.kind === "loading" && status.total ? "" : "w-1/3 animate-[orbita-scan_1.1s_ease-in-out_infinite]"}`}
              style={status.kind === "loading" && status.total ? { width: `${(status.loaded / status.total) * 100}%` } : undefined}
            />
          </div>
        </>
      )}
    </div>
  );
}
