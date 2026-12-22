"use client";

import { useId, useRef } from "react";

/** A control as a bobbin: the more thread wound on it, the higher the value. */
export function Bobbin({ label, value, color, change, text }: { label: string; value: number; color: string; change: (v: number) => void; text?: string }) {
  const id = useId();
  const from = useRef<{ y: number; v: number } | null>(null);
  const set = (v: number) => change(Math.max(0, Math.min(1, Math.round(v * 200) / 200)));
  const r = 5 + value * 17;
  // the belly grows with the thread
  const body = `M${24 - r} 11C${24 - r - 1.5 - value * 2} 22 ${24 - r - 1.5 - value * 2} 38 ${24 - r} 49H${24 + r}C${24 + r + 1.5 + value * 2} 38 ${24 + r + 1.5 + value * 2} 22 ${24 + r} 11Z`;
  return (
    <div
      className="bobbin"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      aria-valuetext={text}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { y: e.clientY, v: value };
      }}
      onPointerMove={(e) => from.current && set(from.current.v + (from.current.y - e.clientY) / (e.shiftKey ? 480 : 130))}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
      onWheel={(e) => set(value - Math.sign(e.deltaY) * 0.04)}
      onKeyDown={(e) => {
        const d = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1 }[e.key];
        if (d) {
          e.preventDefault();
          e.stopPropagation();
          set(value + d);
        }
        if (e.key === "Home") set(0);
        if (e.key === "End") set(1);
      }}
    >
      <svg viewBox="0 0 48 60" aria-hidden>
        <defs>
          <linearGradient id={`${id}s`}>
            <stop offset="0" stopOpacity=".5" />
            <stop offset=".28" stopColor="#fff" stopOpacity=".38" />
            <stop offset=".6" stopOpacity=".06" />
            <stop offset="1" stopOpacity=".58" />
          </linearGradient>
          <pattern id={`${id}t`} width="48" height="3" patternUnits="userSpaceOnUse" patternTransform="skewY(-7)">
            <rect width="48" height="1" opacity=".3" />
          </pattern>
          <linearGradient id={`${id}w`}>
            <stop offset="0" stopColor="#6f431f" />
            <stop offset=".3" stopColor="#e2b57a" />
            <stop offset="1" stopColor="#6a3d1a" />
          </linearGradient>
        </defs>
        <rect x="20" y="8" width="8" height="44" fill={`url(#${id}w)`} />
        <path d={body} fill={color} />
        <path d={body} fill={`url(#${id}t)`} />
        <path d={body} fill={`url(#${id}s)`} />
        <rect x="1.5" y="4" width="45" height="7" rx="3" fill={`url(#${id}w)`} />
        <rect x="1.5" y="49" width="45" height="7" rx="3" fill={`url(#${id}w)`} />
      </svg>
      <span>{label}</span>
      <output>{text ?? Math.round(value * 100)}</output>
    </div>
  );
}
