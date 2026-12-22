"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { drawDial, ringOf, type Scale } from "@/lib/metal";

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Family name of the engraving font, once it is ready to be drawn on a canvas. */
export function useEngraving() {
  const [font, setFont] = useState("monospace");
  useEffect(() => {
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-routed").trim();
    if (face) document.fonts.load(`12px ${face}`).then(() => setFont(face), () => {});
  }, []);
  return font;
}

export function Metal({ height, paint, className }: { height: number; paint: (c: CanvasRenderingContext2D, w: number, h: number, font: string) => void; className?: string }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const font = useEngraving();
  useEffect(() => {
    const el = canvas.current;
    if (!el || !w) return;
    const k = Math.max(1.5, window.devicePixelRatio || 1);
    el.width = Math.round(w * k);
    el.height = Math.round(height * k);
    const c = el.getContext("2d")!;
    c.setTransform(k, 0, 0, k, 0, 0);
    paint(c, w, height, font);
  }, [w, height, paint, font]);
  return (
    <div ref={ref} className={className} style={{ height }}>
      <canvas ref={canvas} className="block h-full w-full" />
    </div>
  );
}

type Props = {
  label: string;
  value: number;
  text: string;
  scale: Scale & { step: number };
  onChange: (v: number) => void;
  onReset: () => void;
  onFocus?: () => void;
  onLabel?: () => void;
  labelTitle?: string;
  lit?: boolean;
  height?: number;
};

/** A lens ring. It follows the pointer like the real one: pull it to the left to raise the value. */
export function Dial({ label, value, text, scale, onChange, onReset, onFocus, onLabel, labelTitle, lit, height = 39 }: Props) {
  const [held, setHeld] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; v: number; moved: boolean; id: number } | null>(null);
  const live = useRef({ value, onChange });
  useEffect(() => {
    live.current = { value, onChange };
  });
  const snap = useCallback(
    (v: number) => {
      const s = Math.round(v / scale.step) * scale.step;
      return Math.max(scale.min, Math.min(scale.max, Math.round(s * 1000) / 1000));
    },
    [scale],
  );
  const paint = useCallback((c: CanvasRenderingContext2D, w: number, h: number, font: string) => drawDial(c, w, h, value, scale, font, held || !!lit), [value, scale, held, lit]);

  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const d = e.deltaY || e.deltaX;
      live.current.onChange(snap(live.current.value - Math.sign(d) * Math.max(scale.step, scale.tick / 5)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [snap, scale]);

  const angleAt = (x: number, w: number) => (Math.asin(Math.max(-1, Math.min(1, (x - w / 2) / (w / 2)))) * 180) / Math.PI;
  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={scale.min}
      aria-valuemax={scale.max}
      aria-valuenow={value}
      aria-valuetext={text}
      className="dial relative cursor-ew-resize touch-pan-y select-none"
      onFocus={onFocus}
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, v: value, moved: false, id: e.pointerId };
        setHeld(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (!d.moved && Math.abs(dx) < 3) return;
        d.moved = true;
        const w = e.currentTarget.clientWidth;
        const next = snap(d.v - ((dx / (w / 2)) * (180 / Math.PI)) / scale.turn / (e.shiftKey ? 5 : 1));
        if (next !== value) onChange(next);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        setHeld(false);
        if (!d || d.moved) return;
        // a click on the scale brings that number under the index
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientY - r.top < r.height - ringOf(r.height)) return;
        const a = angleAt(e.clientX - r.left, r.width);
        if (Math.abs(a) > 4) onChange(snap(Math.round((value + a / scale.turn) / scale.tick) * scale.tick));
      }}
      onPointerCancel={() => {
        drag.current = null;
        setHeld(false);
      }}
      onKeyDown={(e) => {
        const k = e.shiftKey ? 10 : 1;
        const by: Record<string, number> = { ArrowRight: k, ArrowUp: k, ArrowLeft: -k, ArrowDown: -k, PageUp: 10, PageDown: -10 };
        if (e.key in by) onChange(snap(value + by[e.key] * scale.step));
        else if (e.key === "Home") onChange(scale.min);
        else if (e.key === "End") onChange(scale.max);
        else if (e.key === "Delete" || e.key === "Backspace") onReset();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <Metal height={height} paint={paint} />
      <div className="engraved pointer-events-none absolute inset-x-0 top-0 flex justify-between px-[7%] leading-none" style={{ height: height - ringOf(height), fontSize: Math.max(12.5, Math.min(16, height * 0.36)) }}>
        {onLabel ? (
          <button
            type="button"
            tabIndex={-1}
            title={labelTitle}
            className="pointer-events-auto flex h-full cursor-pointer items-center text-[#e6e5df] hover:text-white"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={onLabel}
          >
            {label}
          </button>
        ) : (
          <span className="flex h-full items-center text-[#e6e5df]">{label}</span>
        )}
        <span className="flex h-full items-center tabular-nums" style={{ color: value === scale.base ? "#a3a29c" : "#f2a63b" }}>
          {text}
        </span>
      </div>
    </div>
  );
}
