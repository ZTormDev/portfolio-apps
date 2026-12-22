"use client";
import { useEffect } from "react";
import { autoRings } from "@/lib/auto";
import { settle, turned } from "@/lib/geometry";
import { useT, type Key } from "@/lib/i18n";
import { FULL, NEUTRAL, format, isNeutral } from "@/lib/params";
import { useLab } from "@/lib/store";
import { Dial } from "./dial";

function Tool({ k, on, off, act, icon, extra, late }: { k: Key; on?: boolean; off?: boolean; act: () => void; icon?: string; extra?: boolean; late?: boolean }) {
  const t = useT();
  return (
    <button type="button" className={`tool ${extra ? "extra" : ""} ${late ? "late" : ""}`} aria-pressed={on} disabled={off} onClick={act} title={icon && t(k)} aria-label={icon && t(k)}>
      {icon ? (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d={icon} />
        </svg>
      ) : (
        t(k)
      )}
    </button>
  );
}
const UNDO = "M6.500 3L2.500 7l4 4M3 7h7.500a4.200 4.200 0 0 1 0 8.500H6";
const REDO = "M11.500 3l4 4-4 4M15 7H7.500a4.200 4.200 0 0 0 0 8.500H12";

export function Tools({ onExport }: { onExport: () => void }) {
  const { tool, strip, split, past, future, edit, tones, clipboard, set, change, undo, redo, ring, busy } = useLab();
  const reset = () => change(() => NEUTRAL);
  const auto = () => tones && change((e) => ({ ...e, rings: autoRings(tones, e.rings) }), "auto");
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || document.querySelector("dialog[open]")) return;
      const s = useLab.getState();
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if ((e.ctrlKey || e.metaKey) && k === "y") {
        e.preventDefault();
        s.redo();
      } else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (k === "escape") s.set({ tool: "none", strip: null, split: null });
      else if (k === "c") s.set({ tool: s.tool === "crop" ? "none" : "crop", strip: null, split: null });
      else if (k === "b") s.set({ tool: s.tool === "burn" ? "none" : "burn", strip: null });
      else if (k === "t") s.set({ strip: s.strip ? null : s.ring, tool: "none", split: null });
      else if (k === "y") s.set({ split: s.split === null ? 0.5 : null, strip: null });
      else if (k === "j") s.set({ warn: !s.warn });
      else if (k === "[" || k === "]") s.set({ brush: { ...s.brush, radius: Math.max(0.01, Math.min(0.3, s.brush.radius * (k === "[" ? 0.85 : 1.18))) } });
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const clean = isNeutral(edit);
  return (
    <div className="tools" role="toolbar">
      <Tool k="crop" on={tool === "crop"} off={!!busy} act={() => set({ tool: tool === "crop" ? "none" : "crop", strip: null, split: null, view: null })} />
      <Tool k="burn" on={tool === "burn"} off={!!busy} act={() => set({ tool: tool === "burn" ? "none" : "burn", strip: null, split: null })} />
      <Tool k="strip" on={!!strip} off={!!busy} act={() => set({ strip: strip ? null : ring, tool: "none", split: null })} />
      <Tool k="compare" on={split !== null} off={!!busy} act={() => set({ split: split === null ? 0.5 : null, strip: null, tool: "none" })} />
      <span className="gap" />
      <Tool k="undo" icon={UNDO} off={!past.length} act={undo} />
      <Tool k="redo" icon={REDO} off={!future.length} act={redo} />
      <span className="gap" />
      <Tool k="auto" off={!tones} act={auto} />
      <Tool k="copy" extra off={clean} act={() => set({ clipboard: edit })} />
      {clipboard && <Tool k="paste" extra act={() => change((e) => ({ ...clipboard, crop: e.crop, strokes: e.strokes }))} />}
      <Tool k="reset" late off={clean} act={reset} />
      <span className="flex-1" />
      <Tool k="export" on off={!!busy} act={onExport} />
    </div>
  );
}

const RATIOS: [string, number | "free" | "original"][] = [["free", "free"], ["original", "original"], ["1:1", 1], ["5:4", 5 / 4], ["3:2", 3 / 2], ["16:9", 16 / 9], ["65:24", 65 / 24]];
const ANGLE = { min: -45, max: 45, turn: 3.2, tick: 1, mark: 5, base: 0, step: 0.1 };

export function CropBar() {
  const t = useT();
  const { edit, ratio, set, change, lang, photos, id } = useLab();
  const photo = photos.find((p) => p.id === id)!;
  const size = { w: photo.width, h: photo.height };
  const { crop } = edit;
  const s = turned(size, crop.turns);
  const now = (crop.w * s.w) / (crop.h * s.h);
  const lock = (r: number | "free" | "original") => {
    if (r === "free") return set({ ratio: null });
    let want = r === "original" ? s.w / s.h : r;
    // choosing the same proportion again turns it on its side
    if (r !== "original" && ((ratio && Math.abs(ratio - want) < 0.01) || (!ratio && now < 1))) want = 1 / want;
    set({ ratio: want });
    change((e) => {
      const c = e.crop;
      const area = c.w * s.w * c.h * s.h;
      const w = Math.sqrt(area * want);
      return { ...e, crop: settle(size, { ...c, w: w / s.w, h: w / want / s.h }) };
    }, "ratio");
  };
  const turn = () => change((e) => ({ ...e, crop: { ...e.crop, turns: (e.crop.turns + 1) % 4, cx: 1 - e.crop.cy, cy: e.crop.cx, w: e.crop.h, h: e.crop.w } }));
  const is = (r: number | "free" | "original") => (r === "free" ? !ratio : r === "original" ? !!ratio && Math.abs(ratio - s.w / s.h) < 0.005 && !RATIOS.some(([, v]) => typeof v === "number" && Math.abs(v - ratio) < 0.005) : !!ratio && (Math.abs(ratio - r) < 0.005 || Math.abs(1 / ratio - r) < 0.005));
  return (
    <div className="bar">
      <div className="flex flex-wrap items-center gap-1">
        {RATIOS.map(([name, r]) => (
          <button key={name} type="button" className="chip" aria-pressed={is(r)} onClick={() => lock(r)}>
            {name === "free" || name === "original" ? t(name) : ratio && ratio < 1 && is(r) ? name.split(":").reverse().join(":") : name}
          </button>
        ))}
        <span className="gap" />
        <button type="button" className="chip" onClick={() => { set({ ratio: ratio ? 1 / ratio : null }); turn(); }}>{t("turn")}</button>
        <button type="button" className="chip" onClick={() => change((e) => ({ ...e, crop: { ...e.crop, flip: !e.crop.flip } }))}>{t("flip")}</button>
        <button type="button" className="chip" onClick={() => { set({ ratio: null }); change((e) => ({ ...e, crop: { ...FULL, turns: e.crop.turns, flip: e.crop.flip } }), "whole"); }}>{t("whole")}</button>
        <span className="flex-1" />
        <button type="button" className="chip" aria-pressed onClick={() => set({ tool: "none" })}>{t("done")}</button>
      </div>
      <Dial
        label={t("straighten")}
        value={crop.angle}
        text={`${format({ step: 0.1, min: -45 }, crop.angle, lang)}°`}
        scale={ANGLE}
        onChange={(v) => change((e) => ({ ...e, crop: settle(size, { ...e.crop, angle: v }) }), "angle")}
        onReset={() => change((e) => ({ ...e, crop: { ...e.crop, angle: 0 } }), "angle")}
      />
    </div>
  );
}

const SIZE = { min: 1, max: 30, turn: 5, tick: 1, mark: 5, base: 8, step: 0.5 };
const TIME = { min: 0.1, max: 2, turn: 70, tick: 0.1, mark: 1, base: 0.7, step: 0.05 };

export function BurnBar() {
  const t = useT();
  const { brush, set, edit, change, lang } = useLab();
  return (
    <div className="bar">
      <div className="flex flex-wrap items-center gap-1">
        {(["dodge", "burn"] as const).map((m) => (
          <button key={m} type="button" className="chip" aria-pressed={brush.mode === m} onClick={() => set({ brush: { ...brush, mode: m } })}>
            {t(m === "burn" ? "burnin" : "dodge")}
          </button>
        ))}
        <span className="gap" />
        <button type="button" className="chip" aria-pressed={brush.edges} onClick={() => set({ brush: { ...brush, edges: !brush.edges } })}>{t("edges")}</button>
        <button type="button" className="chip" disabled={!edit.strokes.length} onClick={() => change((e) => ({ ...e, strokes: [] }))}>{t("clearMask")}</button>
        <span className="flex-1" />
        <button type="button" className="chip" aria-pressed onClick={() => set({ tool: "none" })}>{t("done")}</button>
      </div>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Dial label={t("size")} value={brush.radius * 100} text={format({ step: 0.1, min: 0 }, brush.radius * 100, lang)} scale={SIZE} onChange={(v) => set({ brush: { ...brush, radius: v / 100 } })} onReset={() => set({ brush: { ...brush, radius: 0.08 } })} />
        <Dial label={t("time")} value={brush.stops} text={`${format({ step: 0.1, min: 0 }, brush.stops, lang)} EV`} scale={TIME} onChange={(v) => set({ brush: { ...brush, stops: v } })} onReset={() => set({ brush: { ...brush, stops: 0.7 } })} />
      </div>
    </div>
  );
}
