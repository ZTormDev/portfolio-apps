export type Quake = {
  id: string;
  mag: number;
  place: string;
  time: number; // ms since epoch
  lon: number;
  lat: number;
  depth: number; // km
  felt: number;
  tsunami: boolean;
  alert: string | null;
  status: string;
  magType: string;
  stations: number | null;
  url: string;
};

const FEED = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary";

type Feature = {
  id: string;
  properties: {
    mag: number | null;
    place: string | null;
    time: number;
    felt: number | null;
    tsunami: number;
    alert: string | null;
    status: string;
    magType: string | null;
    nst: number | null;
    url: string;
    type: string;
  };
  geometry: { coordinates: [number, number, number | null] };
};

function parse(features: Feature[]): Quake[] {
  return features
    .filter((f) => f.properties.type === "earthquake" && f.properties.mag !== null && f.properties.mag >= 2.5)
    .map((f) => ({
      id: f.id,
      mag: f.properties.mag as number,
      place: f.properties.place ?? "",
      time: f.properties.time,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      depth: Math.max(0, f.geometry.coordinates[2] ?? 0),
      felt: f.properties.felt ?? 0,
      tsunami: f.properties.tsunami === 1,
      alert: f.properties.alert,
      status: f.properties.status,
      magType: f.properties.magType ?? "",
      stations: f.properties.nst,
      url: f.properties.url,
    }))
    .sort((a, b) => a.time - b.time);
}

async function get(name: string, signal?: AbortSignal) {
  const res = await fetch(`${FEED}/${name}.geojson`, { signal });
  if (!res.ok) throw new Error(`USGS ${res.status}`);
  return parse(((await res.json()) as { features: Feature[] }).features);
}

/** Every M2.5+ earthquake of the last 30 days, oldest first. */
export const fetchMonth = (signal?: AbortSignal) => get("2.5_month", signal);
/** M2.5+ of the last day; polled to pick up new events and revised magnitudes. */
export const fetchDay = (signal?: AbortSignal) => get("2.5_day", signal);

/** Adds new events and replaces revised ones. Returns the ids that were not known before. */
export function merge(known: Quake[], incoming: Quake[]) {
  const byId = new Map(known.map((q) => [q.id, q]));
  const fresh = incoming.filter((q) => !byId.has(q.id));
  for (const q of incoming) byId.set(q.id, q);
  return { all: [...byId.values()].sort((a, b) => a.time - b.time), fresh };
}

/** Radiated energy in joules (Gutenberg–Richter energy relation). */
export const energy = (mag: number) => 10 ** (1.5 * mag + 4.8);

/** Great-circle distance in km. */
export function distance(a: { lon: number; lat: number }, b: { lon: number; lat: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Gutenberg–Richter fit: log10 N(≥M) = a − bM.
 * b comes from Aki's maximum-likelihood estimator above the completeness magnitude `mc`,
 * with the usual correction for magnitudes reported in 0.1 steps.
 */
export function gutenbergRichter(quakes: Quake[], mc = 4.5) {
  const above = quakes.filter((q) => q.mag >= mc - 0.05);
  if (above.length < 20) return null;
  const mean = above.reduce((s, q) => s + q.mag, 0) / above.length;
  const b = Math.LOG10E / (mean - (mc - 0.05));
  return { b, a: Math.log10(above.length) + b * mc, mc, n: above.length };
}

/** Depth classes used by seismologists: shallow, intermediate, deep. */
export const DEPTHS = [
  { key: "shallow", max: 70, color: "#e8391a" },
  { key: "intermediate", max: 300, color: "#d99a00" },
  { key: "deep", max: Infinity, color: "#1d4f63" },
] as const;
export type DepthKey = (typeof DEPTHS)[number]["key"];
export const depthClass = (km: number) => DEPTHS.find((d) => km < d.max) ?? DEPTHS[2];
