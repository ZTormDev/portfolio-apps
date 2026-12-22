"use client";
import { useEffect, useRef } from "react";
import { darkroom } from "@/lib/darkroom";
import { FILMS, type Film } from "@/lib/films";
import { useT } from "@/lib/i18n";
import { useLab } from "@/lib/store";

/** A 35 mm cartridge seen from the front. The label is ours: ground, band and the speed of the film. */
function Cartridge({ film, name }: { film: Film; name: string }) {
  const { ground, band, ink, cap } = film.label;
  const id = `c-${film.id}`;
  return (
    <svg viewBox="0 0 60 88" className="relative z-10 h-full w-auto shrink-0 drop-shadow-[3px_4px_3px_rgba(0,0,0,.45)]" aria-hidden>
      <defs>
        <linearGradient id={`${id}s`}>
          <stop offset="0" stopColor="#000" stopOpacity=".62" />
          <stop offset=".16" stopColor="#000" stopOpacity=".16" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".42" />
          <stop offset=".42" stopColor="#fff" stopOpacity=".04" />
          <stop offset=".72" stopColor="#000" stopOpacity=".2" />
          <stop offset="1" stopColor="#000" stopOpacity=".7" />
        </linearGradient>
        <clipPath id={`${id}l`}><path d="M5 14h46v60H5z" /></clipPath>
      </defs>
      <path d="M21 1h14v8H21z" fill="#1a1a1a" />
      <path d="M21 1h14v8H21z" fill={`url(#${id}s)`} />
      <path d="M50 14h8v60h-8z" fill="#17130f" />
      <path d="M5 14h46v60H5z" fill={ground} />
      <g clipPath={`url(#${id}l)`}>
        <path d="M5 14h46v11H5z" fill={band} />
        <path d="M5 27.5h46v2H5z" fill={band} />
        <text transform="translate(33 71) rotate(-90)" fontSize={Math.min(12, 64 / name.length)} fill={ink} className="film-name">{name}</text>
        <text transform="translate(47 71) rotate(-90)" fontSize="11" fill={ink} className="film-name">{film.iso ?? ""}</text>
      </g>
      <path d="M2.5 8.5h51a1.5 1.5 0 0 1 1.5 1.5v4.5H1V10a1.5 1.5 0 0 1 1.500-1.500z" fill={cap} />
      <path d="M1 73.500h54V79a1.500 1.500 0 0 1-1.500 1.500h-51A1.500 1.500 0 0 1 1 79z" fill={cap} />
      <path d="M1 8.500h54v72H1z" fill={`url(#${id}s)`} />
      <path d="M1 14.200h54M1 73.700h54" stroke="#000" strokeOpacity=".45" strokeWidth=".8" />
      <path d="M22 80.500h12v5H22z" fill="#1a1a1a" />
    </svg>
  );
}

export function Shelf() {
  const t = useT();
  const stock = useLab((s) => s.edit.stock);
  const lang = useLab((s) => s.lang);
  const change = useLab.getState().change;
  const frames = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    darkroom.films = (d, w, h) => {
      const row = w * h * 4;
      frames.current.forEach((c, i) => {
        if (!c) return;
        if (c.width !== w) {
          c.width = w;
          c.height = h;
        }
        c.getContext("2d")!.putImageData(new ImageData(d.slice(i * row, (i + 1) * row), w, h), 0, 0);
      });
    };
    return () => {
      darkroom.films = null;
    };
  }, []);
  const pick = (id: string) => change((e) => (e.stock === id ? e : { ...e, stock: id }), `film${id}`);
  return (
    <div role="radiogroup" aria-label={t("films")} className="shelf">
      {FILMS.map((film, i) => {
        const on = stock === film.id;
        return (
          <button key={film.id} type="button" role="radio" aria-checked={on} onClick={() => pick(film.id)} className="stock group" data-on={on || undefined} data-none={film.id === "none" || undefined}>
            {film.id !== "none" && <Cartridge film={film} name={film.name[lang]} />}
            <span className="tongue">
              <i className="perf" />
              <span className="flex min-h-0 flex-1 items-stretch gap-2">
                <canvas ref={(c) => { frames.current[i] = c; }} width={168} height={112} className="h-full w-auto" aria-hidden />
                <span className="flex flex-col justify-center font-engraved leading-tight text-[#f0b54a]">
                  <span className="text-[15px]">{film.name[lang]}</span>
                  {film.iso && <span className="text-[13px] opacity-80">{film.iso}</span>}
                </span>
              </span>
              <i className="perf" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
