"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibre, setWorkerUrl, type FilterSpecification, type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { DEPTHS, type Quake } from "@/lib/quakes";

setWorkerUrl("/maplibre-gl-worker.mjs");

export type Mode = "columns" | "points" | "density";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
// a pitched globe shows what lies ~45° south of its centre, so this frames the Pacific around the equator
const HOME = { center: [172, 44] as [number, number], pitch: 46, bearing: -10 };
/** Zoom at which the globe fills the panel, and the padding that re-centres it (a pitched globe sits low). */
function homeView(el: HTMLElement) {
  const size = Math.min(el.clientWidth, el.clientHeight);
  // MapLibre keeps the ground scale of the centre, so a globe centred at 44° is drawn 1/cos(44°) larger
  return { zoom: Math.max(0.2, Math.log2((size / 160) * Math.cos((HOME.center[1] * Math.PI) / 180))), padding: { top: 0, left: 0, right: 0, bottom: Math.min(el.clientHeight * 0.55, size * 0.58) } };
}

const GRATICULE: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [
    ...Array.from({ length: 18 }, (_, i) => Array.from({ length: 81 }, (_, j) => [i * 20 - 180, j * 2 - 80])),
    ...Array.from({ length: 7 }, (_, i) => Array.from({ length: 121 }, (_, j) => [j * 3 - 180, i * 20 - 60])),
  ].map((coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } })),
};

// Times are stored in minutes from the first event, small enough to survive any float precision in the tiles.
const minutes = (t: number, origin: number) => (t - origin) / 60000;
const DEPTH_COLOR = ["step", ["get", "depth"], DEPTHS[0].color, DEPTHS[0].max, DEPTHS[1].color, DEPTHS[1].max, DEPTHS[2].color];

/** Columns keep a similar on-screen size at any zoom, so their ground size shrinks as you get closer. */
const groundScale = (zoom: number) => 2 ** (-0.86 * (zoom - 1.6));

function hexagon(q: Quake, scale: number) {
  const km = (26 + 11 * (q.mag - 2.5)) * scale;
  const dLat = km / 111.2;
  const dLon = dLat / Math.max(0.15, Math.cos((q.lat * Math.PI) / 180));
  const ring: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i % 6) * (Math.PI / 3);
    ring.push([q.lon + Math.cos(a) * dLon, q.lat + Math.sin(a) * dLat]);
  }
  return ring;
}

const props = (q: Quake, origin: number) => ({ id: q.id, mag: q.mag, depth: q.depth, t: minutes(q.time, origin) });

const columnsData = (quakes: Quake[], origin: number, scale: number): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: quakes.map((q) => ({ type: "Feature", properties: props(q, origin), geometry: { type: "Polygon", coordinates: [hexagon(q, scale)] } })),
});

const pointsData = (quakes: Quake[], origin: number): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: quakes.map((q, i) => ({
    type: "Feature",
    properties: { ...props(q, origin), phase: (i * 0.381966) % 1 },
    geometry: { type: "Point", coordinates: [q.lon, q.lat] },
  })),
});

/** Strips the street map down to a chart: land, water, borders and a few names. */
function chartStyle(base: StyleSpecification): StyleSpecification {
  const keep = /^(background|water|landcover_glacier|landcover_ice_shelf|boundary_2|label_country_\d|label_city|label_city_capital|label_town)$/;
  const layers = base.layers.filter((l) => keep.test(l.id)).map((l) => structuredClone(l));
  for (const l of layers) {
    if (l.type === "background") l.paint = { "background-color": "#f3f6f4" };
    if (l.id === "water" && l.type === "fill") l.paint = { "fill-color": "#c9d5d1", "fill-antialias": true };
    if (l.id === "boundary_2" && l.type === "line") l.paint = { "line-color": "#9fb0a9", "line-width": 0.7 };
    if (l.type === "symbol") l.paint = { "text-color": "#55655f", "text-halo-color": "#f3f6f4", "text-halo-width": 1.2 };
    if (l.type === "symbol" && l.id.startsWith("label_country")) l.minzoom = Math.max(l.minzoom ?? 0, 2.4);
  }
  return { ...base, layers, projection: { type: "globe" }, sky: { "atmosphere-blend": 0 }, light: { anchor: "viewport", color: "#ffffff", intensity: 0.22, position: [1.2, 200, 40] } };
}

export type MapProps = {
  quakes: Quake[]; // already filtered by magnitude and depth, oldest first
  origin: number;
  until: number; // only events up to this moment are drawn
  playing: boolean;
  mode: Mode;
  plates: boolean;
  globe: boolean;
  lang: Lang;
  selected: Quake | null;
  onSelect: (id: string | null) => void;
  label: (q: Quake) => { title: string; sub: string };
};

export default function QuakeMap({ quakes, origin, until, playing, mode, plates, globe, lang, selected, onSelect, label }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; flip: boolean; id: string } | null>(null);
  const scale = useRef(1);
  const spinning = useRef(true);

  const redraw = useEffectEvent((m: MapLibre) => {
    m.getSource<GeoJSONSource>("columns")?.setData(columnsData(quakes, origin, scale.current));
  });
  const pick = useEffectEvent((id: string | null) => onSelect(id));

  // one map for the life of the component
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let m: MapLibre | null = null;
    let frame = 0;
    const ctrl = new AbortController();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    fetch(STYLE_URL, { signal: ctrl.signal })
      .then((r) => r.json() as Promise<StyleSpecification>)
      .then((base) => {
        const { zoom, padding } = homeView(el);
        m = new MapLibre({ container: el, style: chartStyle(base), ...HOME, zoom, minZoom: 0, maxZoom: 11, maxPitch: 70, attributionControl: { compact: true } });
        const mm = m;
        mm.setPadding(padding);
        mm.on("load", () => {
          const empty: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
          scale.current = groundScale(mm.getZoom());
          mm.addSource("plates", { type: "geojson", data: "/plates.json", attribution: 'Placas: <a href="https://github.com/fraxen/tectonicplates">PB2002</a>' });
          mm.addSource("points", { type: "geojson", data: empty, attribution: 'Sismos: <a href="https://earthquake.usgs.gov">USGS</a>' });
          mm.addSource("columns", { type: "geojson", data: empty, tolerance: 0, buffer: 32 });
          mm.addSource("pulse", { type: "geojson", data: empty });
          mm.addSource("picked", { type: "geojson", data: empty });

          mm.addSource("graticule", { type: "geojson", data: GRATICULE });
          mm.addLayer({ id: "graticule", type: "line", source: "graticule", paint: { "line-color": "#10201d", "line-width": 0.6, "line-opacity": 0.13 } });
          mm.addLayer({ id: "plates", type: "line", source: "plates", paint: { "line-color": "#10201d", "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.9, 6, 2], "line-opacity": 0.55 } });
          mm.addLayer({
            id: "density",
            type: "heatmap",
            source: "points",
            layout: { visibility: "none" },
            paint: {
              "heatmap-weight": ["interpolate", ["exponential", 2], ["get", "mag"], 2.5, 0.12, 7, 1],
              "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 0, 9, 3, 22, 8, 60],
              "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 0, 0.9, 6, 2],
              "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(217,154,0,0)", 0.12, "rgba(217,154,0,0.5)", 0.4, "#e8751a", 0.7, "#e8391a", 1, "#6d1206"],
            },
          });
          mm.addLayer({
            id: "pulse",
            type: "circle",
            source: "pulse",
            paint: { "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": DEPTH_COLOR as never, "circle-stroke-width": 1.5, "circle-radius": 0, "circle-pitch-alignment": "map" },
          });
          mm.addLayer({
            id: "points",
            type: "circle",
            source: "points",
            layout: { visibility: "none", "circle-sort-key": ["-", 0, ["get", "mag"]] },
            paint: {
              "circle-color": DEPTH_COLOR as never,
              "circle-opacity": 0.6,
              "circle-stroke-color": "#f3f6f4",
              "circle-stroke-width": 0.6,
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, ["^", 1.75, ["-", ["get", "mag"], 2]], 8, ["*", 2.6, ["^", 1.75, ["-", ["get", "mag"], 2]]]],
            },
          });
          mm.addLayer({
            id: "picked",
            type: "circle",
            source: "picked",
            paint: { "circle-color": "rgba(16,32,29,0.08)", "circle-stroke-color": "#10201d", "circle-stroke-width": 2, "circle-radius": 22, "circle-pitch-alignment": "map" },
          });
          mm.addLayer({
            id: "columns",
            type: "fill-extrusion",
            source: "columns",
            paint: { "fill-extrusion-color": DEPTH_COLOR as never, "fill-extrusion-opacity": 0.92, "fill-extrusion-vertical-gradient": true, "fill-extrusion-height": 0 },
          });
          if (el.clientWidth < 640) el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
          setMap(mm);
        });

        const stop = () => {
          spinning.current = false;
        };
        for (const e of ["mousedown", "wheel", "touchstart"] as const) mm.on(e, stop);

        mm.on("zoom", () => {
          const next = groundScale(mm.getZoom());
          if (Math.abs(Math.log(next / scale.current)) < 0.14) return;
          scale.current = next;
          redraw(mm);
          setHeight(mm, next);
        });

        const hit = (x: number, y: number) => {
          const layers = ["columns", "points"].filter((id) => mm.getLayer(id) && mm.getLayoutProperty(id, "visibility") !== "none");
          if (!layers.length) return null;
          const found = mm.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]], { layers });
          found.sort((a, b) => (b.properties.mag as number) - (a.properties.mag as number));
          return (found[0]?.properties.id as string | undefined) ?? null;
        };
        mm.on("mousemove", (e) => {
          const id = hit(e.point.x, e.point.y);
          mm.getCanvas().style.cursor = id ? "pointer" : "";
          setHover(id ? { x: e.point.x, y: e.point.y, flip: e.point.x > el.clientWidth - 260, id } : null);
        });
        mm.on("mouseout", () => setHover(null));
        mm.on("click", (e) => pick(hit(e.point.x, e.point.y)));

        let prev = performance.now();
        const tick = (now: number) => {
          const dt = Math.min(0.1, (now - prev) / 1000);
          prev = now;
          if (!calm && spinning.current && mm.isStyleLoaded()) mm.setCenter([mm.getCenter().lng - dt * 1.8, mm.getCenter().lat]);
          if (mm.getLayer("pulse")) {
            const phase = ["%", ["+", calm ? 0.4 : now / 2600, ["get", "phase"]], 1];
            mm.setPaintProperty("pulse", "circle-radius", ["+", 3, ["*", phase, ["*", 6, ["-", ["get", "mag"], 1]]]] as never);
            mm.setPaintProperty("pulse", "circle-stroke-opacity", ["-", 1, phase] as never);
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      })
      .catch(() => {});

    return () => {
      ctrl.abort();
      cancelAnimationFrame(frame);
      m?.remove();
      setMap(null);
    };
  }, []);

  // catalog
  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("points")?.setData(pointsData(quakes, origin));
    redraw(map);
    setHeight(map, scale.current);
  }, [map, quakes, origin]);

  // replay position; the cursor moves every frame, so filters are applied at most ~12 times per second
  const applied = useRef(0);
  useEffect(() => {
    if (!map) return;
    const apply = () => {
      applied.current = performance.now();
      const limit = minutes(until, origin);
      const filter = ["<=", ["get", "t"], limit] as FilterSpecification;
      for (const id of ["columns", "points", "density"]) map.setFilter(id, filter);
      const windowMs = (playing ? 14 : 24) * 3600_000;
      map.getSource<GeoJSONSource>("pulse")?.setData(pointsData(quakes.filter((q) => q.time <= until && q.time > until - windowMs), origin));
    };
    const wait = 80 - (performance.now() - applied.current);
    if (wait <= 0) return apply();
    const id = setTimeout(apply, wait);
    return () => clearTimeout(id);
  }, [map, until, origin, quakes, playing]);

  useEffect(() => {
    if (!map) return;
    const show = (id: string, on: boolean) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show("columns", mode === "columns");
    show("points", mode === "points");
    show("density", mode === "density");
    show("pulse", mode !== "density");
    show("plates", plates);
  }, [map, mode, plates]);

  // switching projection also goes back to the overview
  const shownGlobe = useRef(true);
  useEffect(() => {
    if (!map || shownGlobe.current === globe) return;
    shownGlobe.current = globe;
    map.setProjection({ type: globe ? "globe" : "mercator" });
    const el = map.getContainer();
    if (globe) map.easeTo({ ...HOME, ...homeView(el), duration: 900 });
    else map.easeTo({ center: [-150, 12], bearing: 0, pitch: 42, zoom: Math.log2(el.clientWidth / 512) + 0.05, padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: 900 });
    spinning.current = globe;
  }, [map, globe]);

  useEffect(() => {
    if (!map) return;
    for (const l of map.getStyle().layers) {
      if (l.type === "symbol") map.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", `name:${lang}`], ["get", "name:latin"], ["get", "name"]]);
    }
  }, [map, lang]);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("picked")?.setData({
      type: "FeatureCollection",
      features: selected ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [selected.lon, selected.lat] } }] : [],
    });
    if (!selected) return;
    spinning.current = false;
    map.flyTo({ center: [selected.lon, selected.lat], zoom: Math.max(map.getZoom(), 4), pitch: 50, padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: 2200, essential: false });
  }, [map, selected]);

  const hovered = hover && quakes.find((q) => q.id === hover.id);
  const text = hovered && label(hovered);
  return (
    <div className="absolute inset-0">
      <div ref={box} className="size-full" />
      {hover && text && (
        <div
          className="pointer-events-none absolute z-10 max-w-60 bg-ink px-2.5 py-1.5 text-[12px] leading-snug text-sheet"
          style={{ left: hover.x, top: hover.y, transform: `translate(${hover.flip ? "calc(-100% - 12px)" : "12px"}, -50%)` }}
        >
          <p className="font-semibold">{text.title}</p>
          <p className="opacity-70">{text.sub}</p>
        </div>
      )}
    </div>
  );
}

function setHeight(m: MapLibre, scale: number) {
  if (!m.getLayer("columns")) return;
  // exponential in magnitude: M3 is a stub, M7 towers over the globe
  m.setPaintProperty("columns", "fill-extrusion-height", ["*", 52000 * scale, ["^", 2.2, ["-", ["get", "mag"], 2.5]]]);
}
