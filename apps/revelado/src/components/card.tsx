"use client";
import { useMemo, useRef, useState } from "react";
import { toneCurve } from "@/lib/curves";
import { useT } from "@/lib/i18n";
import { HUES, ROMAN, format } from "@/lib/params";
import { useLab, type Histogram } from "@/lib/store";
import type { Mix } from "@/lib/types";
import { Dial } from "./dial";

const grey = (v: number) => `rgb(${Math.round(v * 255)} ${Math.round(v * 255)} ${Math.round(v * 255)})`;

/** Grey scale and colour patches, like the cards photographed next to a painting to print it right. */
export function Card({ show = "both" }: { show?: "both" | "zones" | "colors" }) {
  return (
    <div className="card">
      {show !== "colors" && <Zones />}
      {show !== "zones" && <Patches />}
    </div>
  );
}

function Zones() {
  const t = useT();
  const zones = useLab((s) => s.edit.zones);
  const rings = useLab((s) => s.edit.rings);
  const hist = useLab((s) => s.histogram);
  const hot = useLab((s) => s.zone);
  const lang = useLab((s) => s.lang);
  const { set, change } = useLab.getState();
  const drag = useRef<{ y: number; v: number; h: number } | null>(null);
  const wait = useRef(0);
  // resting on a zone shows where it is in the photo, unless the photo has nothing there
  const point = (i: number | null) => {
    clearTimeout(wait.current);
    if (i === null || drag.current) return set({ zone: null });
    const at = (v: number) => Math.max(0, Math.min(256, Math.round(((v * 2 + 1) / 20) * 255)));
    const some = hist && hist.l.slice(i ? at(i - 1) : 0, at(i)).reduce((a, b) => a + b, 0) / hist.l.reduce((a, b) => a + b, 1);
    if (useLab.getState().zone !== null) set({ zone: null });
    if (some && some > 0.002) wait.current = window.setTimeout(() => set({ zone: i }), 260);
  };
  const curve = useMemo(() => toneCurve({ rings, zones }), [rings, zones]);
  const put = (i: number, v: number) => change((e) => ({ ...e, zones: e.zones.map((z, k) => (k === i ? Math.max(-1, Math.min(1, Math.round(v * 100) / 100)) : z)) }), `zone${i}`);
  return (
    <div className="relative" onPointerLeave={() => point(null)}>
      <div className="flex h-[68px]">
        {zones.map((z, i) => (
          <div
            key={i}
            role="slider"
            tabIndex={0}
            aria-label={`${t("zone")} ${ROMAN[i]}`}
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(z * 100)}
            className="patch relative flex-1 cursor-ns-resize touch-none"
            style={{ background: grey(curve(i / 10)) }}
            onPointerEnter={(e) => e.pointerType === "mouse" && point(i)}
            onPointerDown={(e) => {
              if (e.button) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              point(null);
              drag.current = { y: e.clientY, v: z, h: 90 };
            }}
            onPointerMove={(e) => drag.current && e.currentTarget.hasPointerCapture(e.pointerId) && put(i, drag.current.v - (e.clientY - drag.current.y) / drag.current.h)}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onDoubleClick={() => put(i, 0)}
            onKeyDown={(e) => {
              const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key];
              if (by) put(i, z + by);
              else if (e.key === "Delete" || e.key === "Backspace") put(i, 0);
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <span className="absolute inset-x-0 bottom-1 text-center font-engraved text-[13px]" style={{ color: curve(i / 10) > 0.5 ? "#111" : "#eee" }}>
              {ROMAN[i]}
            </span>
            {z !== 0 && (
              <span className="absolute inset-x-0 top-1 text-center font-engraved text-[12px]" style={{ color: curve(i / 10) > 0.5 ? "#b3260d" : "#ffb45c" }}>
                {format({ step: 1, min: -100 }, z * 100, lang)}
              </span>
            )}
            {hot === i && <span className="absolute inset-0 outline-2 -outline-offset-2 outline-[#ff5a2c]" />}
          </div>
        ))}
      </div>
      {hist && <Hills hist={hist} />}
      <Curve f={curve} />
    </div>
  );
}

/** Histogram drawn over the wedge: difference blending keeps it visible on every grey. */
function Hills({ hist }: { hist: Histogram }) {
  const paths = useMemo(() => {
    const smooth = (h: Uint32Array) => Array.from({ length: 128 }, (_, i) => (h[i * 2] + h[i * 2 + 1] + (h[i * 2 - 1] ?? 0) + (h[i * 2 + 2] ?? 0)) / 4);
    const all = { r: smooth(hist.r), g: smooth(hist.g), b: smooth(hist.b) };
    const inner = [...all.r.slice(3, 124), ...all.g.slice(3, 124), ...all.b.slice(3, 124)].sort((a, b) => a - b);
    const top = Math.max(1, inner[Math.floor(inner.length * 0.985)] * 1.1);
    const line = (h: number[]) => "M0 100" + h.map((v, i) => `L${((i + 0.5) / 128) * 1100} ${(100 - Math.min(1, v / top) * 86).toFixed(1)}`).join("") + "L1100 100Z";
    return { r: line(all.r), g: line(all.g), b: line(all.b) };
  }, [hist]);
  return (
    <svg aria-hidden viewBox="0 0 1100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 h-[68px] w-full mix-blend-difference">
      <path d={paths.r} fill="#f00" fillOpacity=".34" />
      <path d={paths.g} fill="#0f0" fillOpacity=".34" />
      <path d={paths.b} fill="#00f" fillOpacity=".34" />
    </svg>
  );
}

function Curve({ f }: { f: (x: number) => number }) {
  const d = "M" + Array.from({ length: 56 }, (_, i) => `${((i / 55) * 1100).toFixed(0)} ${(97 - f(i / 55) * 94).toFixed(1)}`).join("L");
  return (
    <svg aria-hidden viewBox="0 0 1100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 h-[68px] w-full">
      <path d={d} fill="none" stroke="#000" strokeOpacity=".5" strokeWidth="3.4" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="#fff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const SCALE = { min: -100, max: 100, turn: 1.15, tick: 5, mark: 25, base: 0, step: 1 };

function Patches() {
  const t = useT();
  const mix = useLab((s) => s.edit.mix);
  const lang = useLab((s) => s.lang);
  const change = useLab.getState().change;
  const [open, setOpen] = useState<number | null>(null);
  const put = (i: number, k: number, v: number) => change((e) => ({ ...e, mix: e.mix.map((m, n) => (n === i ? (m.map((x, j) => (j === k ? v : x)) as Mix) : m)) }), `mix${i}${k}`);
  return (
    <div className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(null)}>
      <div className="flex h-9">
        {HUES.map((h, i) => {
          const [hue, sat, light] = mix[i];
          const used = hue || sat || light;
          return (
            <button
              key={i}
              type="button"
              aria-expanded={open === i}
              aria-label={h.name[lang]}
              className="patch relative flex-1 cursor-pointer"
              style={{ background: h.patch }}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {used ? (
                <span className="absolute inset-y-0 right-0 w-1/2" style={{ background: `oklch(from ${h.patch} calc(l + ${light * 0.0022}) calc(c * ${1 + sat / 100}) calc(h + ${hue * 0.32}))` }} />
              ) : null}
              <span className="absolute inset-x-0 bottom-0.5 hidden truncate text-center text-[12px] font-medium sm:block" style={{ color: i === 2 || i === 1 ? "#1c1200" : "#fff" }}>
                {h.name[lang]}
              </span>
              {open === i && <span className="absolute inset-0 outline-2 -outline-offset-2 outline-black" />}
            </button>
          );
        })}
      </div>
      {open !== null && (
        <div className="mix" style={{ left: `min(${(open / 8) * 100}%, 100% - 280px)` }}>
          {(["hue", "sat", "light"] as const).map((k, j) => (
            <Dial
              key={k}
              label={`${t(k)}${j ? "" : `, ${HUES[open].name[lang].toLowerCase()}`}`}
              value={mix[open][j]}
              text={format(SCALE, mix[open][j], lang)}
              scale={SCALE}
              onChange={(v) => put(open, j, v)}
              onReset={() => put(open, j, 0)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
