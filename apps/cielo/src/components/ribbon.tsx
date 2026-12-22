"use client";

import { useEffect, useRef } from "react";
import { direction, sunPosition, type Vec3 } from "@/lib/astro";
import { ambient, exposureFor, luminance, skyRadiance, toneMap } from "@/lib/atmosphere";
import { clock, weekday, type Copy, type Lang } from "@/lib/i18n";
import { clarity } from "@/lib/scene";
import type { Forecast, Place } from "@/lib/weather";

const HEIGHTS = [1.2, 0.6, 0.28, 0.12, 0.03];

type Props = { fc: Forecast; place: Place; time: number; lang: Lang; t: Copy; temp: (c: number) => string; onScrub: (t: number) => void };

/** Ten days as a strip of sky: each column is the colour that hour will have, with temperature and rain on top. */
export function Ribbon({ fc, place, time, lang, t, temp, onScrub }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const first = fc.days[0].time;
  const last = fc.days[fc.days.length - 1].end;

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    // colours do not depend on the size, so they are computed once
    const height = fc.elevation / 1000;
    const night: Vec3 = [1.5e-4, 2.3e-4, 4.4e-4];
    const columns = fc.hours.map((h) => {
      const s = sunPosition(h.time, place.lat, place.lon);
      const sun = direction(s);
      const { haze } = clarity(h, null);
      const lum = luminance(ambient(sun, height, haze));
      const exposure = exposureFor(lum + 3e-4);
      const cover = 1 - (1 - h.low) * (1 - h.mid * 0.75) * (1 - h.high * 0.25);
      const dark = Math.min(0.55, (h.rain + h.snow) * 0.2);
      return HEIGHTS.map((el) => {
        const c = skyRadiance(direction({ az: s.az + Math.PI / 2, el }), sun, height, haze, 9);
        const grey = lum * (0.95 - dark) * (0.85 + el * 0.15);
        return `rgb(${toneMap([0, 1, 2].map((k) => c[k] * (1 - cover * 0.85) + grey * cover * 0.85 + night[k]) as Vec3, exposure).join()})`;
      });
    });
    const temps = fc.hours.map((h) => h.temp);
    const lo = Math.min(...temps);
    const hi = Math.max(...temps);

    const draw = () => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const c = cv.getContext("2d")!;
      // one pixel per hour, then stretched: scaling blends the hours
      const strip = document.createElement("canvas");
      strip.width = columns.length;
      strip.height = HEIGHTS.length;
      const sc = strip.getContext("2d")!;
      columns.forEach((col, x) =>
        col.forEach((color, y) => {
          sc.fillStyle = color;
          sc.fillRect(x, y, 1, 1);
        }),
      );
      c.imageSmoothingQuality = "high";
      c.drawImage(strip, 0, 0, cv.width, cv.height);
      c.scale(dpr, dpr);
      const X = (ms: number) => ((ms - first) / (last - first)) * w;

      c.fillStyle = "rgba(255,255,255,0.78)";
      for (const x of fc.hours) {
        const mm = x.rain + x.snow;
        if (mm <= 0.05) continue;
        const bar = Math.min(h * 0.45, 3 + Math.sqrt(mm) * 11);
        c.fillRect(X(x.time), h - bar, Math.max(1, w / columns.length - 0.6), bar);
      }
      c.strokeStyle = "rgba(255,255,255,0.35)";
      c.lineWidth = 1;
      for (const d of fc.days.slice(1)) {
        const x = Math.round(X(d.time)) + 0.5;
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      const Y = (v: number) => h * 0.88 - ((v - lo) / Math.max(4, hi - lo)) * h * 0.42;
      const trace = (color: string, width: number) => {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        fc.hours.forEach((x, i) => (i ? c.lineTo(X(x.time), Y(x.temp)) : c.moveTo(X(x.time), Y(x.temp))));
        c.stroke();
      };
      c.lineJoin = "round";
      trace("rgba(8,18,34,0.35)", 5);
      trace("#fff", 2);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [fc, place, first, last]);

  const noon = 43200_000;
  return (
    <div className="relative h-full min-w-0 flex-1 has-focus-visible:outline-2 has-focus-visible:outline-white">
      <canvas ref={canvas} className="size-full" />
      <div className="on-sky pointer-events-none absolute inset-0 flex">
        {fc.days.map((d, i) => (
          <div key={d.time} className="min-w-0 flex-1 overflow-hidden pl-1.5 pt-1.5 text-[12px] leading-tight sm:pl-2.5 sm:pt-2 sm:text-[13px]">
            <p className="truncate font-semibold capitalize">
              <span className="max-sm:hidden">{i === 0 ? t.today : weekday(lang, fc.timezone, d.time + noon)}</span>
              <span className="sm:hidden">{weekday(lang, fc.timezone, d.time + noon, "narrow")}</span>
            </p>
            <p className="condensed truncate sm:text-[15px]">
              {temp(d.max)}
              <span className="ml-1 opacity-70 max-sm:hidden">{temp(d.min)}</span>
            </p>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-0 top-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgb(8_18_34/0.7)]" style={{ left: `${((time - first) / (last - first)) * 100}%` }}>
        <span className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-white" />
      </div>
      <input
        type="range"
        aria-label={t.timeline}
        aria-valuetext={`${weekday(lang, fc.timezone, time)} ${clock(lang, fc.timezone, time)}`}
        min={first}
        max={last - 3600_000}
        step={600_000}
        value={time}
        onChange={(e) => onScrub(Number(e.target.value))}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
