import type { Tones } from "./photos";
import type { Edit } from "./types";
import { RING, clampRing } from "./params";

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** A first print: brings the middle to the middle grey, opens the ends and never clips on purpose. */
export function autoRings(t: Tones, rings: Edit["rings"]): Edit["rings"] {
  const room = Math.log2(linear(0.97) / Math.max(0.02, linear(t.p99)));
  const wish = Math.log2(linear(0.45) / Math.max(0.004, linear(t.p50))) * 0.55;
  const exposure = Math.max(-1.2, Math.min(1.5, wish, wish > 0 ? Math.max(0.15, room + 0.7) : 1.5));
  const lift = 2 ** (exposure / 2.4);
  const high = Math.min(1, t.p99 * lift);
  const low = Math.min(1, t.p10 * lift);
  const next = {
    exposure,
    highlights: high > 0.9 ? -Math.min(60, (high - 0.8) * 190 + Math.max(0, exposure) * 22) : 0,
    shadows: Math.max(0, Math.min(55, (0.16 - low) * 330)),
    whites: Math.max(-10, Math.min(45, (0.95 - high) * 170)),
    blacks: -Math.max(0, Math.min(40, (t.p1 * lift - 0.02) * 240)),
    contrast: Math.max(0, Math.min(22, (0.62 - (t.p90 - t.p10)) * 70)),
    vibrance: Math.max(0, Math.min(35, (0.32 - t.chroma) * 110)),
    clarity: 8,
  };
  const out = { ...rings };
  for (const [id, v] of Object.entries(next) as [keyof typeof next, number][]) out[id] = clampRing(RING[id], v);
  return out;
}
