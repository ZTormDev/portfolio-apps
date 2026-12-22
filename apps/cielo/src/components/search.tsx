"use client";

import { useEffect, useRef, useState } from "react";
import type { Copy, Lang } from "@/lib/i18n";
import { PRESETS, searchPlaces, type Place } from "@/lib/weather";

export function Search({ t, lang, onPick, onClose }: { t: Copy; lang: Lang; onPick: (p: Place) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; places: Place[] }>({ q: "", places: [] });
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const query = q.trim();
  const searching = query.length >= 2;
  const list = searching ? found.places : PRESETS;

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (query.length < 2) return;
    const ctrl = new AbortController();
    const id = setTimeout(() => {
      searchPlaces(query, lang, ctrl.signal)
        .then((places) => {
          setFound({ q: query, places });
          setActive(0);
        })
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [query, lang]);

  const locate = () =>
    navigator.geolocation.getCurrentPosition((p) =>
      onPick({ name: lang === "es" ? "Mi ubicación" : "My location", region: "", lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
    );

  return (
    <div
      className="fixed inset-0 z-40 bg-night/90"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + list.length) % Math.max(1, list.length));
        }
        if (e.key === "Enter" && list[active]) onPick(list[active]);
      }}
    >
      <div role="dialog" aria-label={t.search} className="mx-auto mt-[12svh] w-[min(560px,calc(100vw-32px))]">
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.search}
          aria-label={t.search}
          autoComplete="off"
          spellCheck={false}
          className="condensed w-full border-b-2 border-white bg-transparent pb-3 text-[40px] font-medium tracking-[-0.01em] focus-visible:outline-none! placeholder:text-white/45"
        />
        <div className="mt-6 flex items-baseline justify-between text-[13px] text-white/70">
          <span>{searching ? "" : t.views}</span>
          {"geolocation" in navigator && (
            <button type="button" className="hover:text-white" onClick={locate}>
              {t.here}
            </button>
          )}
        </div>
        <ul className="mt-2">
          {list.map((p, i) => (
            <li key={`${p.lat},${p.lon}`}>
              <button
                type="button"
                onClick={() => onPick(p)}
                onPointerMove={() => setActive(i)}
                className={`flex w-full items-baseline justify-between gap-4 px-3 py-2.5 text-left ${i === active ? "bg-white text-night" : ""}`}
              >
                <span className="text-[19px] font-medium">{p.name}</span>
                <span className="truncate text-[13px] opacity-70">{p.region}</span>
              </button>
            </li>
          ))}
          {searching && found.q === query && list.length === 0 && <li className="px-3 py-2.5 text-white/70">{t.noResults}</li>}
        </ul>
      </div>
    </div>
  );
}
