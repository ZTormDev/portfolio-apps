/// <reference lib="webworker" />
// Parses the TLE catalog and propagates every satellite with SGP4 off the main thread.
// Positions are returned in scene units (Earth radius = 1), Earth-fixed frame, three.js axes (y = north).

import { gstime, propagate, twoline2satrec, eciToEcf, type SatRec } from "./sgp4";
import { classify, type SatMeta } from "./catalog";
import { EARTH_RADIUS_KM, MU } from "./constants";

type InMsg = { type: "init"; text: string } | { type: "step"; id: number; t0: number; t1: number };

let recs: SatRec[] = [];

function positions(t: number): Float32Array {
  const out = new Float32Array(recs.length * 3);
  const date = new Date(t);
  const gmst = gstime(date);
  for (let i = 0; i < recs.length; i++) {
    const pv = propagate(recs[i], date);
    const p = pv?.position;
    if (!p || !Number.isFinite(p.x)) continue; // left at the origin: hidden inside the Earth
    const e = eciToEcf(p, gmst);
    out[i * 3] = e.x / EARTH_RADIUS_KM;
    out[i * 3 + 1] = e.z / EARTH_RADIUS_KM;
    out[i * 3 + 2] = -e.y / EARTH_RADIUS_KM;
  }
  return out;
}

self.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === "init") {
    const lines = msg.text.split(/\r?\n/);
    const meta: SatMeta[] = [];
    recs = [];
    for (let i = 0; i + 2 < lines.length; i++) {
      const name = lines[i].trim();
      const l1 = lines[i + 1];
      const l2 = lines[i + 2];
      if (!l1?.startsWith("1 ") || !l2?.startsWith("2 ")) continue;
      i += 2;
      try {
        const rec = twoline2satrec(l1, l2);
        if (rec.error) continue;
        const nRadS = rec.no / 60;
        const a = Math.cbrt(MU / (nRadS * nRadS));
        const revsPerDay = (rec.no * 1440) / (2 * Math.PI);
        const norad = Number(l1.slice(2, 7)) || Number(rec.satnum) || 0;
        recs.push(rec);
        meta.push({
          name,
          norad,
          cat: classify(name, norad, revsPerDay),
          periodMin: (2 * Math.PI) / rec.no,
          inclDeg: (rec.inclo * 180) / Math.PI,
          apogeeKm: a * (1 + rec.ecco) - EARTH_RADIUS_KM,
          perigeeKm: a * (1 - rec.ecco) - EARTH_RADIUS_KM,
          l1,
          l2,
        });
      } catch {
        // malformed element set: skip it
      }
    }
    self.postMessage({ type: "meta", meta });
    return;
  }
  if (msg.type === "step") {
    const a = positions(msg.t0);
    const b = positions(msg.t1);
    self.postMessage({ type: "pos", id: msg.id, t0: msg.t0, t1: msg.t1, a, b }, [a.buffer, b.buffer]);
  }
};
