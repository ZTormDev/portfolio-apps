"use client";

import { useEffect, useRef } from "react";
import { day, num, type Copy, type Lang } from "@/lib/i18n";
import { depthClass, type Quake } from "@/lib/quakes";

/** The month drawn like a seismograph drum: every event is a burst whose swing is its magnitude. */
export function Drum({
  quakes,
  start,
  end,
  cursor,
  lang,
  t,
  selected,
  onScrub,
}: {
  quakes: Quake[];
  start: number;
  end: number;
  cursor: number;
  lang: Lang;
  t: Copy;
  selected: Quake | null;
  onScrub: (time: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef(cursor);
  const paint = useRef<() => void>(() => {});

  // The traces are expensive, so the whole month is drawn twice off screen (recorded / still to come)
  // and moving the cursor only copies a slice of each.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;

    const render = () => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const font = getComputedStyle(cv).fontFamily;
      const X = (time: number) => ((time - start) / (end - start)) * w;
      const base = h - 18;
      const mid = base / 2;

      const layer = (recorded: boolean) => {
        const off = document.createElement("canvas");
        off.width = cv.width;
        off.height = cv.height;
        const c = off.getContext("2d")!;
        c.scale(dpr, dpr);

        // one rule per local midnight, dates as often as they fit
        const d = new Date(start);
        d.setHours(24, 0, 0, 0);
        const every = Math.max(1, Math.ceil(64 / (w / 30)));
        c.font = `10.5px ${font}`;
        for (let i = 0; d.getTime() < end; i++, d.setDate(d.getDate() + 1)) {
          const x = Math.round(X(d.getTime())) + 0.5;
          const major = i % every === 0;
          c.strokeStyle = major ? "#b3c0ba" : "#d5ddd9";
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, major ? h : base);
          c.stroke();
          if (major && x < w - 40) {
            c.fillStyle = "#55655f";
            c.fillText(day(lang, d.getTime()), x + 4, h - 5);
          }
        }

        c.strokeStyle = recorded ? "#10201d" : "#c3cdc8";
        c.beginPath();
        c.moveTo(0, mid);
        c.lineTo(w, mid);
        c.stroke();
        for (const q of quakes) {
          const x = X(q.time);
          const a = ((q.mag - 2.2) / 5.4) ** 1.7 * (mid - 4);
          const len = 2 + a * 0.22;
          c.strokeStyle = !recorded ? "#c3cdc8" : q.mag >= 5 ? depthClass(q.depth).color : "#10201d";
          c.lineWidth = q.mag >= 5.5 ? 1.3 : 0.9;
          c.beginPath();
          c.moveTo(x, mid);
          // a sharp onset, then a decaying coda
          for (let s = 0; s <= len; s += 0.8) c.lineTo(x + s, mid + Math.sin(s * 2.4 + 1.2) * a * Math.exp((-2.6 * s) / len));
          c.stroke();
        }
        return off;
      };
      const past = layer(true);
      const future = layer(false);

      // the three strongest events get a name, unless they would overlap
      const named: { x: number; time: number; text: string }[] = [];
      for (const q of [...quakes].sort((a, b) => b.mag - a.mag).slice(0, 6)) {
        const x = X(q.time);
        if (named.length < 3 && named.every((n) => Math.abs(n.x - x) > 56)) named.push({ x, time: q.time, text: `M ${num(lang, q.mag, 1)}` });
      }

      const c = cv.getContext("2d")!;
      paint.current = () => {
        const at = cursorRef.current;
        const cx = Math.min(w - 1, Math.max(1, X(at)));
        const split = Math.round(cx * dpr);
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, cv.width, cv.height);
        if (split > 0) c.drawImage(past, 0, 0, split, cv.height, 0, 0, split, cv.height);
        if (split < cv.width) c.drawImage(future, split, 0, cv.width - split, cv.height, split, 0, cv.width - split, cv.height);
        c.scale(dpr, dpr);
        c.font = `600 11px ${font}`;
        c.fillStyle = "#10201d";
        for (const n of named) {
          if (n.time > at) continue;
          const right = n.x > w - 60;
          c.textAlign = right ? "right" : "left";
          c.fillText(n.text, right ? n.x - 6 : n.x + 14, 13);
        }
        if (selected) {
          const x = X(selected.time);
          c.beginPath();
          c.moveTo(x - 5, base);
          c.lineTo(x + 5, base);
          c.lineTo(x, base - 8);
          c.fill();
        }
        c.fillStyle = "#e8391a";
        c.fillRect(cx - 1, 0, 2, base);
      };
      paint.current();
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(cv);
    document.fonts.ready.then(render);
    return () => ro.disconnect();
  }, [quakes, start, end, lang, selected]);

  useEffect(() => {
    cursorRef.current = cursor;
    paint.current();
  }, [cursor]);

  return (
    <div className="relative h-full min-w-0 flex-1 has-focus-visible:outline-2 has-focus-visible:outline-ink">
      <canvas ref={canvas} className="size-full" />
      <input
        type="range"
        aria-label={t.scrub}
        aria-valuetext={day(lang, cursor)}
        min={start}
        max={end}
        step={3600_000}
        value={cursor}
        onChange={(e) => onScrub(Number(e.target.value))}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
