"use client";

import { useEffect, useRef, useState } from "react";
import { fetchDepth, type Level } from "@/lib/binance";
import { fmt, fmtCompact } from "@/lib/format";
import type { Copy, Lang } from "@/lib/i18n";
import { useMarket } from "@/lib/store";
import { C } from "./theme";

/** Cumulative market depth (500 levels per side via REST, refreshed every 3 s) drawn on a canvas. */
export function DepthChart({ t, lang }: { t: Copy; lang: Lang }) {
  const asset = useMarket((s) => s.asset);
  const pdp = useMarket((s) => s.filters[s.asset]?.priceDp ?? 2);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [book, setBook] = useState<{ bids: Level[]; asks: Level[] } | null>(null);
  const [hover, setHover] = useState<{ x: number; w: number; price: number; side: "bid" | "ask"; total: number } | null>(null);
  const geo = useRef<{ lo: number; hi: number; maxQ: number; w: number; h: number; cb: [number, number][]; ca: [number, number][] } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const load = () => fetchDepth(asset, 500, ctrl.signal).then(setBook).catch(() => {});
    load();
    const id = setInterval(load, 3000);
    return () => {
      clearInterval(id);
      ctrl.abort();
    };
  }, [asset]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !book || !book.bids.length || !book.asks.length) return;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      const ctx = cv.getContext("2d")!;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const mid = (book.bids[0][0] + book.asks[0][0]) / 2;
      const range = mid * 0.012; // ±1.2 % around the mid price
      const lo = mid - range;
      const hi = mid + range;
      const cb: [number, number][] = [];
      const ca: [number, number][] = [];
      let s = 0;
      for (const [p, q] of book.bids) {
        if (p < lo) break;
        cb.push([p, (s += q)]);
      }
      s = 0;
      for (const [p, q] of book.asks) {
        if (p > hi) break;
        ca.push([p, (s += q)]);
      }
      const maxQ = Math.max(cb.at(-1)?.[1] ?? 0, ca.at(-1)?.[1] ?? 0) || 1;
      const pad = 18;
      const X = (p: number) => ((p - lo) / (hi - lo)) * w;
      const Y = (q: number) => h - pad - (q / maxQ) * (h - pad - 10);
      geo.current = { lo, hi, maxQ, w, h, cb, ca };

      const area = (pts: [number, number][], color: string, fill: string, toLeft: boolean) => {
        if (!pts.length) return;
        ctx.beginPath();
        ctx.moveTo(X(pts[0][0]), Y(0));
        let prevQ = 0;
        for (const [p, q] of pts) {
          ctx.lineTo(X(p), Y(prevQ));
          ctx.lineTo(X(p), Y(q));
          prevQ = q;
        }
        ctx.lineTo(toLeft ? 0 : w, Y(prevQ));
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.lineTo(toLeft ? 0 : w, Y(0));
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, fill);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fill();
      };
      area(cb, C.up, "rgba(42,211,139,0.28)", true);
      area(ca, C.down, "rgba(255,77,97,0.28)", false);

      // axis
      ctx.fillStyle = C.muted;
      ctx.font = "10px ui-monospace, monospace";
      ctx.textAlign = "center";
      for (let i = 0; i <= 4; i++) {
        const p = lo + ((hi - lo) * i) / 4;
        ctx.fillText(fmt(lang, p, Math.min(pdp, 2)), Math.min(Math.max(X(p), 30), w - 30), h - 4);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(X(mid), 6);
      ctx.lineTo(X(mid), h - pad);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [book, lang, pdp]);

  const onMove = (e: React.PointerEvent) => {
    const g = geo.current;
    if (!g) return;
    const r = (e.target as HTMLElement).getBoundingClientRect();
    const x = e.clientX - r.left;
    const price = g.lo + (x / g.w) * (g.hi - g.lo);
    const mid = (g.lo + g.hi) / 2;
    const side = price < mid ? "bid" : "ask";
    const pts = side === "bid" ? g.cb : g.ca;
    let total = 0;
    for (const [p, q] of pts) {
      if (side === "bid" ? p >= price : p <= price) total = q;
      else break;
    }
    setHover({ x, w: g.w, price, side, total });
  };

  return (
    <div className="relative h-full min-h-0" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div className="pointer-events-none absolute left-3 top-2 flex gap-4 font-mono text-[11px]">
        <span className="text-up">■ {t.bids}</span>
        <span className="text-down">■ {t.asks}</span>
      </div>
      {hover && (
        <>
          <div className="pointer-events-none absolute inset-y-0 w-px bg-white/30" style={{ left: hover.x }} />
          <div
            className="pointer-events-none absolute top-8 border border-line bg-bg/95 px-2.5 py-1.5 font-mono text-[11px]"
            style={{ left: Math.min(hover.x + 10, hover.w - 170) }}
          >
            <p className="text-muted">
              {t.price} <span className="text-fg">{fmt(lang, hover.price, pdp)}</span>
            </p>
            <p className="text-muted">
              {t.total} <span className={hover.side === "bid" ? "text-up" : "text-down"}>{fmtCompact(lang, hover.total)}</span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
