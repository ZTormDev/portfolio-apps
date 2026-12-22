"use client";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { isNeutral } from "@/lib/params";
import { ACCEPT } from "@/lib/photos";
import { useLab } from "@/lib/store";
import type { Photo } from "@/lib/types";

const facts = (p: Photo) => [p.exif.focal && `${Math.round(p.exif.focal)}mm`, p.exif.aperture && `f/${p.exif.aperture}`, p.exif.shutter, p.exif.iso && `ISO ${p.exif.iso}`].filter(Boolean).join("  ");

/** The roll: every photo on a contact strip, with the chosen one marked in grease pencil. */
export function Contact() {
  const t = useT();
  const photos = useLab((s) => s.photos);
  const id = useLab((s) => s.id);
  const edits = useLab((s) => s.edits);
  const thumbs = useLab((s) => s.thumbs);
  const lang = useLab((s) => s.lang);
  const { open, remove, add } = useLab.getState();
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = here.current;
    const roll = el?.parentElement?.parentElement;
    if (!el || !roll) return;
    const x = el.offsetLeft - roll.clientWidth / 2 + el.clientWidth / 2;
    roll.scrollTo({ left: x, behavior: "smooth" });
  }, [id]);
  return (
    <div className="roll" aria-label={t("photos")} role="group">
      <div className="roll-film">
        {photos.map((p, i) => {
          const on = p.id === id;
          const place = p.credit ? p.credit.place[lang] : p.name.replace(/\.[^.]+$/, "");
          const edited = edits[p.id] && !isNeutral(edits[p.id]);
          return (
            <div key={p.id} ref={on ? here : undefined} className="frame group">
              <button type="button" aria-pressed={on} aria-label={place} onClick={() => open(p.id)} className="relative block h-[60px] w-[90px] cursor-pointer">
                {/* eslint-disable-next-line @next/next/no-img-element -- blobs and tiny local files */}
                <img src={thumbs[p.id] ?? p.thumb} alt="" draggable={false} className="h-full w-full object-cover" />
                {on && (
                  <svg aria-hidden viewBox="0 0 100 70" className="absolute -inset-[5px] h-[70px] w-[100px] overflow-visible" fill="none" stroke="#ff3b1f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 6C30 3.500 70 4.500 96 4c1.500 20-.5 42 .5 61.500C66 67.500 32 65.500 4.500 67 3 45 5.500 25 3.500 2.500" />
                  </svg>
                )}
                {edited && !on && (
                  <svg aria-hidden viewBox="0 0 20 20" className="absolute right-1 bottom-1 h-4 w-4" fill="none" stroke="#ff3b1f" strokeWidth="3.200" strokeLinecap="round"><path d="M3 11c2 2 3 4 4 6C9 11 13 6 18 2.500" /></svg>
                )}
              </button>
              {!p.url && (
                <button type="button" aria-label={t("remove")} title={t("remove")} onClick={() => remove(p.id)} className="absolute top-3 right-0.5 hidden h-6 w-6 cursor-pointer items-center justify-center bg-black/75 text-white group-hover:flex group-focus-within:flex">
                  <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.800"><path d="M1 1l8 8M9 1L1 9" /></svg>
                </button>
              )}
              <span className="edge" title={facts(p)}>
                <b>{i + 1}</b>
                <span className="truncate">{place}</span>
              </span>
            </div>
          );
        })}
        <label className="frame cursor-pointer text-[#f0b54a] hover:text-white">
          <input type="file" multiple accept={ACCEPT} className="peer sr-only" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ""; }} />
          <span className="flex h-[60px] w-[90px] flex-col items-center justify-center gap-1 bg-[#2a221d] font-engraved text-[14px] peer-focus-visible:outline-2 peer-focus-visible:outline-white">
            <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="1.800" aria-hidden><path d="M9 1v16M1 9h16" /></svg>
            {t("open")}
          </span>
          <span className="edge"><b>{photos.length + 1}</b></span>
        </label>
      </div>
    </div>
  );
}

export { facts };
