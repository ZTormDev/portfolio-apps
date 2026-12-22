"use client";

import { ago, dateTime, num, placeName, tnt, type Copy, type Lang } from "@/lib/i18n";
import { depthClass, distance, energy, type Quake } from "@/lib/quakes";

const coord = (lang: Lang, v: number, pos: string, neg: string) => `${num(lang, Math.abs(v), 2)}° ${v >= 0 ? pos : neg}`;

export function Detail({ q, all, now, t, lang, onClose }: { q: Quake; all: Quake[]; now: number; t: Copy; lang: Lang; onClose: () => void }) {
  const cls = depthClass(q.depth);
  const near = all.filter((o) => o.id !== q.id && distance(o, q) < 200).length;
  const rows: [string, string][] = [
    [t.time, `${dateTime(lang, q.time)} (${ago(lang, q.time, now)})`],
    [t.coords, `${coord(lang, q.lat, "N", "S")}, ${coord(lang, q.lon, "E", lang === "es" ? "O" : "W")}`],
    [t.released, `${tnt(lang, energy(q.mag))} ${t.tnt}`],
    [t.nearby, `${num(lang, near)} ${t.nearbyN}`],
    ...(q.stations ? [[t.stations, num(lang, q.stations)] as [string, string]] : []),
    ...(q.felt ? [[t.felt, num(lang, q.felt)] as [string, string]] : []),
    [t.status, q.status === "reviewed" ? t.reviewed : t.automatic],
  ];

  return (
    <aside className="absolute inset-x-3 bottom-3 z-20 bg-sheet sm:inset-x-auto sm:right-4 sm:top-4 sm:bottom-auto sm:w-[320px]" aria-label={placeName(lang, q.place)}>
      <div className="flex items-start gap-4 p-4 pb-3" style={{ background: cls.color, color: "#fff" }}>
        <p className="wide text-[54px] font-bold leading-[0.85] tracking-[-0.04em]">{num(lang, q.mag, 1)}</p>
        <p className="min-w-0 flex-1 text-[14px] font-semibold leading-tight">{placeName(lang, q.place)}</p>
        <button type="button" onClick={onClose} aria-label={t.close} className="-mr-1 -mt-1 grid size-7 shrink-0 place-items-center text-lg leading-none hover:bg-black/15">
          ×
        </button>
      </div>

      {/* depth, to scale: 0 to 700 km below the surface */}
      <div className="flex gap-4 border-b border-rule p-4">
        <svg width="64" height="96" viewBox="0 0 64 96" aria-hidden="true" className="shrink-0">
          <rect y="4" width="64" height="9.2" fill="#e8391a" opacity="0.22" />
          <rect y="13.2" width="64" height="30.2" fill="#d99a00" opacity="0.2" />
          <rect y="43.4" width="64" height="52.6" fill="#1d4f63" opacity="0.18" />
          <line x1="0" x2="64" y1="4" y2="4" stroke="#10201d" strokeWidth="1.5" />
          <line x1="32" x2="32" y1="4" y2={4 + (Math.min(q.depth, 690) / 700) * 92} stroke="#10201d" strokeDasharray="2 2" />
          <circle cx="32" cy={4 + (Math.min(q.depth, 690) / 700) * 92} r="4.5" fill={cls.color} stroke="#f3f6f4" strokeWidth="1.5" />
        </svg>
        <div className="self-center">
          <p className="wide text-[26px] font-semibold leading-none tracking-[-0.02em]">
            {num(lang, q.depth, q.depth < 100 ? 1 : 0)} <span className="text-[14px] font-normal">km</span>
          </p>
          <p className="mt-1 text-[12px] text-soft">
            {t.depth}: {t[cls.key].toLowerCase()}
          </p>
        </div>
      </div>

      <dl className="px-4 py-3 text-[12.5px]">
        {rows.map(([k, v], i) => (
          <div key={k} className={`flex justify-between gap-4 py-0.5 ${i > 3 ? "max-sm:hidden" : ""}`}>
            <dt className="shrink-0 text-soft">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {q.tsunami && <p className="mx-4 mb-3 border-l-4 border-deep pl-2 text-[12.5px] font-medium">{t.tsunami}</p>}
      <a href={q.url} target="_blank" rel="noopener noreferrer" className="block border-t border-rule px-4 py-2.5 text-[12.5px] font-semibold hover:bg-ink hover:text-sheet">
        {t.official} ↗
      </a>
    </aside>
  );
}
