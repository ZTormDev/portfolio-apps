import type { Vec3 } from "./astro";

// CPU twin of the GLSL scattering in shaders.ts. It lights clouds and terrain, drives the exposure
// and paints the timeline, so the interface always matches the rendered sky.
const RG = 6360;
const RA = 6420;
const RAY: Vec3 = [5.802e-3, 13.558e-3, 33.1e-3];
const OZO: Vec3 = [0.65e-3, 1.881e-3, 0.085e-3];
const MIE = 3.996e-3;
const BOUNCE: Vec3 = [0.55, 0.8, 1.2]; // tint of the light scattered down from the upper air
export const SUN = 20;

const exitDistance = (r: number, mu: number, R: number) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + R * R));
const hitsGround = (r: number, mu: number) => mu < 0 && r * r * (mu * mu - 1) + RG * RG >= 0;
const ozone = (h: number) => Math.max(0, 1 - Math.abs(h - 25) / 15);

/** Fraction of sunlight that reaches height `h` (km) when the sun is at `sinEl`. */
export function transmittance(h: number, sinEl: number, haze: number, steps = 10): Vec3 {
  const r = RG + Math.max(0.001, h);
  if (hitsGround(r, sinEl)) return [0, 0, 0];
  const len = exitDistance(r, sinEl, RA);
  let dr = 0;
  let dm = 0;
  let doz = 0;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) ** 2;
    const b = ((i + 1) / steps) ** 2;
    const t = ((a + b) / 2) * len;
    const ds = (b - a) * len;
    const hh = Math.sqrt(r * r + t * t + 2 * r * t * sinEl) - RG;
    dr += Math.exp(-hh / 8) * ds;
    dm += Math.exp(-hh / 1.2) * ds;
    doz += ozone(hh) * ds;
  }
  return [0, 1, 2].map((c) => Math.exp(-(RAY[c] * dr + MIE * 1.11 * haze * dm + OZO[c] * doz))) as Vec3;
}

/** Sky radiance seen from height `h0` (km) towards `rd`. */
export function skyRadiance(rd: Vec3, sun: Vec3, h0: number, haze: number, steps = 14): Vec3 {
  const r0 = RG + Math.max(0.01, h0);
  const mu = Math.max(rd[1], 0.002);
  const len = exitDistance(r0, mu, RA);
  const c = rd[0] * sun[0] + rd[1] * sun[1] + rd[2] * sun[2];
  const pr = 0.0596831 * (1 + c * c);
  const g = 0.8;
  const pm = (0.1193662 * (1 - g * g) * (1 + c * c)) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5);
  const out: Vec3 = [0, 0, 0];
  const od: Vec3 = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) ** 2;
    const b = ((i + 1) / steps) ** 2;
    const t = ((a + b) / 2) * len;
    const ds = (b - a) * len;
    const r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * mu);
    const h = r - RG;
    const sinEl = (r0 * sun[1] + t * c) / r;
    const T = transmittance(h, sinEl, haze, 5);
    const up = transmittance(Math.max(h, 26), sinEl, haze, 5);
    const above = 0.2 * up[0] + 0.5 * up[1] + 0.3 * up[2];
    const R = Math.exp(-h / 8);
    const M = Math.exp(-h / 1.2) * haze * MIE;
    const oz = ozone(h);
    for (let k = 0; k < 3; k++) {
      const ext = (RAY[k] * R + M * 1.11 + OZO[k] * oz) * ds;
      const sc = (RAY[k] * R * pr + M * pm) * T[k] + (RAY[k] * R + M) * (0.016 * T[k] + 0.009 * above * BOUNCE[k]);
      out[k] += Math.exp(-(od[k] + ext / 2)) * sc * ds * SUN;
      od[k] += ext;
    }
  }
  return out;
}

export const luminance = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Average colour of the sky dome: the light that fills shadows. */
export function ambient(sun: Vec3, h0: number, haze: number): Vec3 {
  const out: Vec3 = [0, 0, 0];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2;
    const el = i % 2 ? 0.35 : 0.95;
    const c = skyRadiance([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], sun, h0, haze, 8);
    for (let k = 0; k < 3; k++) out[k] += c[k] / n;
  }
  return out;
}

/** Eye adaptation: compresses the million-fold range between noon and midnight, but leaves nights dark. */
export const exposureFor = (lum: number) => 0.5 * Math.max(lum, 1.2e-4) ** -0.64;

export const toneMap = (c: Vec3, exposure: number) => c.map((v) => Math.round(255 * (1 - Math.exp(-v * exposure)) ** (1 / 2.2))) as Vec3;
