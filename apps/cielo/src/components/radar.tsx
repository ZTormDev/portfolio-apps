"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibre, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { clock, type Copy, type Lang } from "@/lib/i18n";
import type { Place } from "@/lib/weather";

setWorkerUrl("/maplibre-gl-worker.mjs");

type Frame = { time: number; path: string };

/** Two hours of precipitation radar, looped. */
export default function Radar({ place, timezone, t, lang, onClose }: { place: Place; timezone: string; t: Copy; lang: Lang; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [at, setAt] = useState(0);
  const [map, setMap] = useState<MapLibre | null>(null);

  useEffect(() => {
    const m = new MapLibre({
      container: box.current!,
      style: "https://tiles.openfreemap.org/styles/dark",
      center: [place.lon, place.lat],
      zoom: 5,
      maxZoom: 9,
      attributionControl: { compact: true },
    });
    m.setMissingStyleImageResolver((id) => void m.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) })); // the style asks for an icon its sprite lacks
    let alive = true;
    m.on("load", async () => {
      const data = (await fetch("https://api.rainviewer.com/public/weather-maps.json").then((r) => r.json())) as { host: string; radar: { past: Frame[] } };
      if (!alive) return;
      const list = data.radar.past;
      const firstLabel = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
      list.forEach((f, i) => {
        m.addSource(`r${i}`, {
          type: "raster",
          tiles: [`${data.host}${f.path}/512/{z}/{x}/{y}/2/1_1.png`],
          tileSize: 512,
          maxzoom: 7,
          attribution: '<a href="https://www.rainviewer.com">RainViewer</a>',
        });
        m.addLayer({ id: `r${i}`, type: "raster", source: `r${i}`, paint: { "raster-opacity": 0, "raster-opacity-transition": { duration: 0 }, "raster-fade-duration": 0 } }, firstLabel);
      });
      m.addSource("place", { type: "geojson", data: { type: "Point", coordinates: [place.lon, place.lat] } });
      m.addLayer({ id: "place", type: "circle", source: "place", paint: { "circle-radius": 5, "circle-color": "#fff", "circle-stroke-color": "#0b1422", "circle-stroke-width": 2 } });
      setFrames(list);
      setAt(list.length - 1);
      setMap(m);
    });
    return () => {
      alive = false;
      m.remove();
    };
  }, [place]);

  useEffect(() => {
    if (!frames.length) return;
    const id = setTimeout(() => setAt((a) => (a + 1) % frames.length), at === frames.length - 1 ? 1400 : 350);
    return () => clearTimeout(id);
  }, [frames, at]);

  useEffect(() => {
    if (map) frames.forEach((_, i) => map.setPaintProperty(`r${i}`, "raster-opacity", i === at ? 0.8 : 0));
  }, [map, frames, at]);

  return (
    <div className="fixed inset-0 z-40 bg-night" role="dialog" aria-label={t.radar} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div ref={box} className="size-full" />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-5 sm:p-8">
        <div className="on-sky">
          <p className="text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[34px]">{place.name}</p>
          <p className="condensed mt-2 text-[72px] font-medium leading-none">{frames[at] ? clock(lang, timezone, frames[at].time * 1000) : ""}</p>
          <p className="mt-2 text-[13px] text-white/75">{t.radarNote}</p>
        </div>
        <button type="button" onClick={onClose} autoFocus className="pointer-events-auto bg-white px-4 py-2 text-[14px] font-semibold text-night">
          {t.close}
        </button>
      </div>
      <div className="absolute inset-x-5 bottom-12 flex gap-1 sm:inset-x-8">
        {frames.map((f, i) => (
          <button key={f.time} type="button" aria-label={clock(lang, timezone, f.time * 1000)} onClick={() => setAt(i)} className="group h-6 flex-1 py-2.5">
            <span className={`block h-1 ${i === at ? "bg-white" : "bg-white/30 group-hover:bg-white/60"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
