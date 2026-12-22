"use client";

import { useEffect, useRef } from "react";
import { drawOverlay } from "@/lib/overlay";
import { makeSheet } from "@/lib/render";
import { scene } from "@/lib/scene";
import { fitTools, showAll, useSign } from "@/lib/store";
import { attach } from "@/lib/tools";

export function Stage({ children }: { children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), sheet = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = box.current!, top = over.current!, c = top.getContext("2d")!, paper = makeSheet(sheet.current!), detach = attach(el);
    let raf = 0, seen: unknown = null, tick = -1, dpr = 1, first = true;
    const fit = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight, old = useSign.getState().size, { view } = useSign.getState();
      if (!w || !h) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      paper.resize(w, h, dpr);
      top.width = Math.round(w * dpr); top.height = Math.round(h * dpr);
      // Keep the same place in the middle when the window changes size.
      useSign.setState({ size: { w, h }, view: { ...view, x: view.x + (old.w - w) / 2 / view.z, y: view.y + (old.h - h) / 2 / view.z } });
      if (first) { first = false; showAll(); fitTools(); }
    });
    fit.observe(el);
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      paper.frame(t);
      const s = useSign.getState();
      if (s !== seen || scene.tick !== tick) { seen = s; tick = scene.tick; drawOverlay(c, dpr); }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); fit.disconnect(); detach(); };
  }, []);

  return (
    <div ref={box} className="stage">
      <canvas ref={sheet} aria-hidden />
      <canvas ref={over} aria-hidden />
      {children}
    </div>
  );
}
