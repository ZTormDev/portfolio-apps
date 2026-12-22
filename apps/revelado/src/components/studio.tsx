"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT, type Key } from "@/lib/i18n";
import { ACCEPT } from "@/lib/photos";
import { useLab } from "@/lib/store";
import type { Lang } from "@/lib/types";
import { Barrel } from "./barrel";
import { BurnBar, CropBar, Tools } from "./bars";
import { Card } from "./card";
import { Contact } from "./contact";
import { ExportDialog } from "./export";
import { Shelf } from "./shelf";
import { Stage } from "./stage";

const CODE = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/revelado";
const wide = () => window.matchMedia("(min-width: 1080px)");
const useWide = () => useSyncExternalStore((f) => { const m = wide(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => wide().matches, () => true);

export function Studio({ lang }: { lang: Lang }) {
  const t = useT();
  const big = useWide();
  const { tool, strip, problem, set, add, restore } = useLab();
  const [exporting, setExporting] = useState(false);
  const [over, setOver] = useState(false);
  const [tab, setTab] = useState<"lens" | "films" | "tones">("lens");
  useEffect(() => {
    set({ lang });
    void restore();
  }, [lang, set, restore]);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) void add(files);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [add]);

  const extra = tool === "crop" ? <CropBar /> : tool === "burn" ? <BurnBar /> : null;
  const drop = {
    onDragOver: (e: React.DragEvent) => {
      if (![...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      void add([...e.dataTransfer.files]);
    },
  };
  const notes = (
    <>
      {strip && <p className="note">{t("stripPick")}</p>}
      {problem && (
        <p role="alert" className="note !bg-[#b3260d]">
          {t(problem === "webgl" ? "webgl" : "badFormat")}
          <button type="button" aria-label={t("done")} className="ml-3 cursor-pointer" onClick={() => set({ problem: null })}>
            <svg width="11" height="11" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.800"><path d="M1 1l8 8M9 1L1 9" /></svg>
          </button>
        </p>
      )}
      {over && <div className="tray">{t("drop")}</div>}
    </>
  );
  const credit = <Credit />;

  if (big)
    return (
      <main className="studio" {...drop}>
        <aside className="flex min-h-0 flex-col">
          <h1 className="display px-1 text-[43px] leading-none">Revelado</h1>
          <Shelf />
        </aside>
        <section className="relative flex min-h-0 min-w-0 flex-col gap-2.5">
          <Tools onExport={() => setExporting(true)} />
          <div className="relative flex min-h-0 flex-1">
            <Stage />
            {notes}
          </div>
          {extra ?? <Card />}
          <Contact />
        </section>
        <aside className="flex min-h-0 flex-col justify-between gap-2">
          <Barrel fit />
          {credit}
        </aside>
        {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      </main>
    );
  const tabs: [typeof tab, Key][] = [["lens", "lens"], ["films", "films"], ["tones", "tones"]];
  return (
    <main className="flex min-h-svh flex-col gap-2 p-2.5" {...drop}>
      <div className="flex items-end justify-between px-1">
        <h1 className="display text-[30px] leading-none">Revelado</h1>
        <label className="tool cursor-pointer">
          <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ""; }} />
          {t("open")}
        </label>
      </div>
      <div className="sticky top-0 z-30 -mx-2.5 flex flex-col gap-2 bg-[#777] px-2.5 pt-1.5 pb-2">
        <div className="relative flex h-[44svh]">
          <Stage />
          {notes}
        </div>
        <div className="-mx-2.5 overflow-x-auto px-2.5 [scrollbar-width:none]"><Tools onExport={() => setExporting(true)} /></div>
        {!extra && (
          <div role="tablist" className="grid grid-cols-3 border-2 border-black">
            {tabs.map(([id, k]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="cursor-pointer py-1.5 text-[15px] font-semibold aria-selected:bg-black aria-selected:text-white">
                {t(k)}
              </button>
            ))}
          </div>
        )}
      </div>
      {extra ?? (
        <>
          <div hidden={tab !== "lens"}><Barrel /></div>
          <div hidden={tab !== "films"}><Shelf /></div>
          <div hidden={tab !== "tones"}><Card /></div>
        </>
      )}
      <div className="-mx-2.5 mt-1"><Contact /></div>
      {credit}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </main>
  );
}

function Credit() {
  const t = useT();
  const lang = useLab((s) => s.lang);
  const photo = useLab((s) => s.photos.find((p) => p.id === s.id));
  return (
    <footer className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-1 text-[13px] text-black">
      <a href="https://ztormdev.vercel.app" className="font-semibold hover:underline">Sebastián Soto</a>
      <a href={CODE} className="hover:underline">{t("code")}</a>
      <a href={lang === "es" ? "?lang=en" : "?"} className="hover:underline" onClick={(e) => { e.preventDefault(); const next = lang === "es" ? "en" : "es"; useLab.getState().set({ lang: next }); history.replaceState(null, "", next === "en" ? "?lang=en" : location.pathname); }}>{lang === "es" ? "English" : "Español"}</a>
      <span className="ml-auto truncate">{photo?.credit ? `${photo.credit.author}, CC0` : t("privacy")}</span>
    </footer>
  );
}
