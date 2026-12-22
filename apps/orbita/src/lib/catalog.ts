/**
 * Satellite catalog: CelesTrak "active" group as TLE, served by our cached /api/catalog proxy
 * and kept in Cache Storage for 2 hours. If both fail, a bundled snapshot is used
 * (element sets a few days old are still accurate to a few kilometres).
 */

export const CATALOG_URL = "/api/catalog";
const FALLBACK_URL = "/catalog-fallback.tle";
const CACHE = "orbita-catalog-v1";
const MAX_AGE = 2 * 60 * 60 * 1000; // CelesTrak updates every few hours and asks clients not to re-download more often

export const CATEGORIES = ["stations", "starlink", "oneweb", "gnss", "geo", "earth", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_COLORS: Record<Category, string> = {
  stations: "#ffffff",
  starlink: "#6ea8ff",
  oneweb: "#3fd0c9",
  gnss: "#ffcf5a",
  geo: "#ff7a59",
  earth: "#7be495",
  other: "#8b8b96",
};

/** Metadata computed by the worker for every satellite (index = position in the buffers). */
export type SatMeta = {
  name: string;
  norad: number;
  cat: Category;
  periodMin: number;
  inclDeg: number;
  apogeeKm: number;
  perigeeKm: number;
  l1: string;
  l2: string;
};

const STATION_IDS = new Set([25544, 48274, 49044, 53239, 54216]); // ISS, Tiangong modules
const GNSS = /^(GPS|NAVSTAR|GLONASS|COSMOS 2[45]\d\d \(GLONASS|GSAT0|GALILEO|BEIDOU|QZS|IRNSS|NAVIC)/;
const EARTH = /^(NOAA|METEOR|GOES|METOP|FENGYUN|FY-|HIMAWARI|LANDSAT|SENTINEL|TERRA|AQUA|SUOMI|JPSS|WORLDVIEW|PLEIADES|SPOT|GAOFEN|CARTOSAT|RESURS|KANOPUS|ICEYE|CAPELLA|SKYSAT|DOVE|FLOCK|LEMUR|SWARM|LANDMAPPER|ELEKTRO|ARKTIKA|DMSP|SMAP|GRACE|CRYOSAT|JASON|SARAL|HAIYANG|ZIYUAN|YAOGAN)/;

export function classify(name: string, norad: number, revsPerDay: number): Category {
  if (STATION_IDS.has(norad)) return "stations";
  if (name.startsWith("STARLINK")) return "starlink";
  if (name.startsWith("ONEWEB")) return "oneweb";
  if (GNSS.test(name)) return "gnss";
  if (revsPerDay > 0.9 && revsPerDay < 1.1) return "geo";
  if (EARTH.test(name)) return "earth";
  return "other";
}

/** Downloads the catalog (with progress) or returns the cached copy. */
export async function loadCatalog(onProgress: (loaded: number, total: number) => void): Promise<{ text: string; fetchedAt: number }> {
  const cache = "caches" in globalThis ? await caches.open(CACHE) : null;
  const hit = await cache?.match(CATALOG_URL);
  const hitAt = Number(hit?.headers.get("x-fetched-at") ?? 0);
  if (hit && Date.now() - hitAt < MAX_AGE) return { text: await hit.text(), fetchedAt: hitAt };

  try {
    const res = await fetch(CATALOG_URL);
    if (!res.ok || !res.body) throw new Error(`catalog ${res.status}`);
    const total = Number(res.headers.get("content-length") ?? 0);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress(loaded, total);
    }
    const text = await new Blob(chunks as BlobPart[]).text();
    if (!text.includes("\n1 ")) throw new Error("Unexpected catalog format");
    const fetchedAt = Date.now();
    await cache?.put(CATALOG_URL, new Response(text, { headers: { "x-fetched-at": String(fetchedAt) } }));
    return { text, fetchedAt };
  } catch {
    if (hit) return { text: await hit.text(), fetchedAt: hitAt }; // stale is better than nothing
    const res = await fetch(FALLBACK_URL);
    if (!res.ok) throw new Error("No catalog available");
    return { text: await res.text(), fetchedAt: 0 };
  }
}
