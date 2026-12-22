import {
  degreesLat,
  degreesLong,
  degreesToRadians,
  ecfToLookAngles,
  eciToEcf,
  eciToGeodetic,
  gstime,
  jday,
  propagate,
  shadowFraction,
  sunPos,
  twoline2satrec,
  type SatRec,
} from "./sgp4";
import type { SatMeta } from "./catalog";
import { AU_KM, EARTH_RADIUS_KM } from "./constants";

export type Vec3 = [number, number, number];
export type Observer = { name: string; lat: number; lon: number };

/** Earth-fixed km → scene units (Earth radius 1, y = north). */
const toScene = (x: number, y: number, z: number): Vec3 => [x / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM, -y / EARTH_RADIUS_KM];

export function latLonToScene(lat: number, lon: number, r = 1): Vec3 {
  const la = degreesToRadians(lat);
  const lo = degreesToRadians(lon);
  return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo)];
}

const recCache = new Map<number, SatRec>();
export function satrecOf(meta: SatMeta): SatRec {
  let rec = recCache.get(meta.norad);
  if (!rec) {
    rec = twoline2satrec(meta.l1, meta.l2);
    recCache.set(meta.norad, rec);
  }
  return rec;
}

/** Direction to the Sun in scene coordinates (unit vector). */
export function sunDirection(date: Date): Vec3 {
  const { rsun } = sunPos(jday(date));
  const e = eciToEcf(rsun, gstime(date));
  const [x, y, z] = toScene(e.x, e.y, e.z);
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}

export type SatState = {
  pos: Vec3;
  lat: number;
  lon: number;
  altKm: number;
  speedKms: number;
  sunlit: boolean;
};

export function satState(rec: SatRec, date: Date): SatState | null {
  const pv = propagate(rec, date);
  if (!pv) return null;
  const gmst = gstime(date);
  const ecf = eciToEcf(pv.position, gmst);
  const geo = eciToGeodetic(pv.position, gmst);
  const v = pv.velocity;
  return {
    pos: toScene(ecf.x, ecf.y, ecf.z),
    lat: degreesLat(geo.latitude),
    lon: degreesLong(geo.longitude),
    altKm: geo.height,
    speedKms: Math.hypot(v.x, v.y, v.z),
    sunlit: shadowFraction(sunPos(jday(date)).rsun, pv.position) < 1,
  };
}

/**
 * One full revolution as a closed ellipse. Inertial points are all rotated with the *current* sidereal time,
 * so the ring stays fixed relative to the globe the way mission-control displays draw it.
 */
export function orbitPath(rec: SatRec, date: Date, periodMin: number, steps = 256): Vec3[] {
  const gmst = gstime(date);
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = new Date(date.getTime() + (i / steps) * periodMin * 60_000);
    const pv = propagate(rec, t);
    if (!pv) continue;
    const e = eciToEcf(pv.position, gmst);
    pts.push(toScene(e.x, e.y, e.z));
  }
  return pts;
}

/** Sub-satellite points (ground track) from `fromMin` to `toMin` minutes around `date`, slightly above the surface. */
export function groundTrack(rec: SatRec, date: Date, fromMin: number, toMin: number, steps = 240): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = new Date(date.getTime() + (fromMin + (i / steps) * (toMin - fromMin)) * 60_000);
    const pv = propagate(rec, t);
    if (!pv) continue;
    const geo = eciToGeodetic(pv.position, gstime(t));
    pts.push(latLonToScene(degreesLat(geo.latitude), degreesLong(geo.longitude), 1.004));
  }
  return pts;
}

export type Pass = {
  start: Date;
  peak: Date;
  end: Date;
  maxEl: number;
  startAz: number;
  endAz: number;
  /** Satellite lit by the Sun while the observer is in darkness: visible to the naked eye. */
  visible: boolean;
};

function lookAt(rec: SatRec, obs: Observer, t: Date) {
  const pv = propagate(rec, t);
  if (!pv) return null;
  const gmst = gstime(t);
  const gd = { latitude: degreesToRadians(obs.lat), longitude: degreesToRadians(obs.lon), height: 0.5 };
  const look = ecfToLookAngles(gd, eciToEcf(pv.position, gmst));
  return { el: (look.elevation * 180) / Math.PI, az: (look.azimuth * 180) / Math.PI, eci: pv.position };
}

function sunElevation(obs: Observer, t: Date): number {
  const { rsun } = sunPos(jday(t));
  const gmst = gstime(t);
  const s = eciToEcf({ x: rsun.x * AU_KM, y: rsun.y * AU_KM, z: rsun.z * AU_KM }, gmst);
  const gd = { latitude: degreesToRadians(obs.lat), longitude: degreesToRadians(obs.lon), height: 0.5 };
  return (ecfToLookAngles(gd, s).elevation * 180) / Math.PI;
}

/** Passes above `minEl` degrees in the next `hours`, coarse 20 s scan refined to the second at the edges. */
export function predictPasses(rec: SatRec, obs: Observer, from: Date, hours = 48, minEl = 10, max = 6): Pass[] {
  const passes: Pass[] = [];
  const step = 20_000;
  const end = from.getTime() + hours * 3600_000;
  let inPass = false;
  let cur: Partial<Pass> & { maxEl: number } = { maxEl: -90 };

  const refine = (lo: number, hi: number, rising: boolean) => {
    for (let k = 0; k < 12; k++) {
      const mid = (lo + hi) / 2;
      const above = (lookAt(rec, obs, new Date(mid))?.el ?? -90) >= minEl;
      if (above === rising) hi = mid;
      else lo = mid;
    }
    return new Date(hi);
  };

  for (let t = from.getTime(); t < end && passes.length < max; t += step) {
    const l = lookAt(rec, obs, new Date(t));
    if (!l) return passes;
    if (l.el >= minEl && !inPass) {
      inPass = true;
      const start = t === from.getTime() ? new Date(t) : refine(t - step, t, true);
      cur = { start, maxEl: l.el, peak: new Date(t), startAz: lookAt(rec, obs, start)?.az ?? l.az };
    }
    if (inPass && l.el > cur.maxEl) {
      cur.maxEl = l.el;
      cur.peak = new Date(t);
    }
    if (inPass && l.el < minEl) {
      inPass = false;
      const stop = refine(t - step, t, false);
      const peak = cur.peak!;
      const peakEci = lookAt(rec, obs, peak)!.eci;
      const lit = shadowFraction(sunPos(jday(peak)).rsun, peakEci) < 1;
      passes.push({
        start: cur.start!,
        peak,
        end: stop,
        maxEl: cur.maxEl,
        startAz: cur.startAz!,
        endAz: lookAt(rec, obs, stop)?.az ?? 0,
        visible: lit && sunElevation(obs, peak) < -6,
      });
    }
  }
  return passes;
}

const COMPASS = {
  es: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"],
  en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
};
export const compass = (az: number, lang: "es" | "en") => COMPASS[lang][Math.round((((az % 360) + 360) % 360) / 45) % 8];
