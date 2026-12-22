"use client";
import { useRef } from "react";
import type { View } from "@/lib/engine/engine";
import { inside, settle, turned, type Size } from "@/lib/geometry";
import { useLab } from "@/lib/store";
import type { Crop } from "@/lib/types";

/** Handles over the photo. The frame stays upright; the photo turns behind it. */
export function CropFrame({ photo, stage, view }: { photo: Size; stage: Size; view: View }) {
  const crop = useLab((s) => s.edit.crop);
  const ratio = useRatio();
  const drag = useRef<{ x: number; y: number; crop: Crop; hx: number; hy: number } | null>(null);
  const t = turned(photo, crop.turns);
  const w = crop.w * t.w * view.scale;
  const h = crop.h * t.h * view.scale;
  const cx = stage.w / 2 - view.x * view.scale;
  const cy = stage.h / 2 - view.y * view.scale;

  const start = (e: React.PointerEvent, hx: number, hy: number) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop, hx, hy };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / view.scale;
    const dy = (e.clientY - d.y) / view.scale;
    const a = (d.crop.angle * Math.PI) / 180;
    const shift = (x: number, y: number) => {
      const fx = d.crop.flip ? -x : x;
      return { cx: d.crop.cx + (Math.cos(a) * fx + Math.sin(a) * y) / t.w, cy: d.crop.cy + (-Math.sin(a) * fx + Math.cos(a) * y) / t.h };
    };
    let next: Crop;
    if (!d.hx && !d.hy) next = { ...d.crop, ...shift(dx, dy) };
    else {
      let nw = Math.max(60, d.crop.w * t.w + dx * d.hx);
      let nh = Math.max(60, d.crop.h * t.h + dy * d.hy);
      if (ratio) {
        if (!d.hx) nw = nh * ratio;
        else if (!d.hy) nh = nw / ratio;
        else if (nw / nh > ratio) nh = nw / ratio;
        else nw = nh * ratio;
      }
      next = { ...d.crop, ...shift(((nw - d.crop.w * t.w) / 2) * d.hx, ((nh - d.crop.h * t.h) / 2) * d.hy), w: nw / t.w, h: nh / t.h };
    }
    if (!inside(photo, next)) {
      // go as far as the photo allows
      let lo = 0;
      let hi = 1;
      const mix = (k: number): Crop => ({ ...d.crop, cx: d.crop.cx + (next.cx - d.crop.cx) * k, cy: d.crop.cy + (next.cy - d.crop.cy) * k, w: d.crop.w + (next.w - d.crop.w) * k, h: d.crop.h + (next.h - d.crop.h) * k });
      if (!d.hx && !d.hy) next = settle(photo, next);
      if (d.hx || d.hy || !inside(photo, next)) {
        const goal = next;
        for (let i = 0; i < 14; i++) {
          const m = (lo + hi) / 2;
          if (inside(photo, mix(m))) lo = m;
          else hi = m;
        }
        next = goal === next ? mix(lo) : next;
      }
    }
    useLab.getState().change((s) => ({ ...s, crop: next }), "crop");
  };
  const end = () => {
    drag.current = null;
  };
  const on = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
  const handles: [number, number, string][] = [[-1, -1, "nwse-resize"], [1, -1, "nesw-resize"], [1, 1, "nwse-resize"], [-1, 1, "nesw-resize"], [0, -1, "ns-resize"], [1, 0, "ew-resize"], [0, 1, "ns-resize"], [-1, 0, "ew-resize"]];
  return (
    <div className="absolute" style={{ left: cx - w / 2, top: cy - h / 2, width: w, height: h }}>
      <div className="absolute inset-0 cursor-move touch-none shadow-[0_0_0_9999px_rgba(119,119,119,.72)] outline-2 outline-white" onPointerDown={(e) => start(e, 0, 0)} {...on}>
        {[1, 2].map((i) => (
          <span key={i} className="absolute inset-y-0 w-px bg-white/60" style={{ left: `${(i * 100) / 3}%` }} />
        ))}
        {[1, 2].map((i) => (
          <span key={i} className="absolute inset-x-0 h-px bg-white/60" style={{ top: `${(i * 100) / 3}%` }} />
        ))}
      </div>
      {handles.map(([x, y, cursor]) => (
        <div
          key={`${x}${y}`}
          className="absolute flex h-9 w-9 touch-none items-center justify-center"
          style={{ left: `calc(${(x + 1) * 50}% - 18px)`, top: `calc(${(y + 1) * 50}% - 18px)`, cursor }}
          onPointerDown={(e) => start(e, x, y)}
          {...on}
        >
          <span className="block bg-white shadow-[0_0_0_1px_rgba(0,0,0,.5)]" style={{ width: x && y ? 12 : x ? 6 : 26, height: x && y ? 12 : y ? 6 : 26 }} />
        </div>
      ))}
    </div>
  );
}

const useRatio = () => useLab((s) => s.ratio);
