"use client";

import { useEffect, useRef } from "react";
import type { Item } from "@/lib/model";
import { drawItems, boundsOf } from "@/lib/paint";
import { boxOf } from "@/lib/store";
import { onFont } from "@/lib/word";

/** A small painting of some items. */
export function Thumb({ items, light, w, h, pad = 2 }: { items: Item[]; light: number; w: number; h: number; pad?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const c = ref.current!, ctx = c.getContext("2d")!, k = 2, seen = items.map((i) => (i.hidden ? { ...i, hidden: false } : i)), b = items.length > 1 ? boundsOf(items, light) : boxOf(seen, light);
      c.width = w * k; c.height = h * k;
      if (!Number.isFinite(b.x0)) return;
      const z = Math.min((w - pad * 2) / (b.x1 - b.x0 || 1), (h - pad * 2) / (b.y1 - b.y0 || 1)) * k;
      ctx.setTransform(z, 0, 0, z, (w * k) / 2 - ((b.x0 + b.x1) / 2) * z, (h * k) / 2 - ((b.y0 + b.y1) / 2) * z);
      drawItems(ctx, items.length > 1 ? items : seen, light, null);
    };
    // Dragging changes the item many times per second; the picture can wait.
    const t = setTimeout(draw, 120), off = onFont(draw);
    return () => { clearTimeout(t); off(); };
  }, [items, light, w, h, pad]);
  return <canvas ref={ref} style={{ width: w, height: h }} aria-hidden />;
}
