import { direction, moonPosition, siderealTime, sunPosition, type Vec3 } from "./astro";
import { ambient, exposureFor, luminance, SUN, transmittance } from "./atmosphere";
import type { Scene } from "./renderer";
import type { Hour, Place } from "./weather";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const scale = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Haze and clear-air distance from the forecast visibility and the measured fine particles. */
export function clarity(w: Hour, pm25: number | null) {
  // forecasts cap visibility near 24 km, so high values are read as "clear" and stretched;
  // low values are fog lying on the ground, which is drawn separately
  const v = Math.max(w.rain + w.snow > 0.3 ? 6 : 12, w.visibility);
  const dust = 1 + (pm25 ?? 8) / 70;
  const reach = Math.min(150, v * (1 + (v / 11) ** 2)) / dust;
  return { reach: Math.max(0.25, reach * 0.62), haze: clamp(0.55 + 26 / reach, 0.7, 5) * Math.sqrt(dust) };
}

/** Density (1/km) of the shallow fog layer. Models often report valley mist under a clear sky: keep that one thin. */
const groundFog = (w: Hour) => (w.code === 45 || w.code === 48 ? clamp(1.1 / Math.max(0.2, w.visibility), 1.3, 2.6) : clamp(0.5 / Math.max(0.2, w.visibility) - 0.06, 0, 0.45));

/** Turns weather, place and time into the light and matter the renderer draws. */
export function buildScene(place: Place, w: Hour, time: number, height: number, pm25: number | null, drift: [number, number]): Scene {
  const s = sunPosition(time, place.lat, place.lon);
  const m = moonPosition(time, place.lat, place.lon);
  const sun = direction(s);
  const moon = direction(m);
  const { reach, haze } = clarity(w, pm25);

  const day = smooth(-0.1, 0.12, s.el);
  const night = 1 - smooth(-0.3, -0.07, s.el);
  const moonUp = smooth(-0.02, 0.12, m.el) * m.lit ** 1.6;
  const moonLight = 1.1e-4 * moonUp * night;

  const wet = w.rain + w.snow;
  // hourly rain and cloud cover come from different models and sometimes disagree
  const cover = Math.max(clamp(1 - (1 - w.low) * (1 - w.mid * 0.75)), 0.82 * smooth(0.02, 0.6, wet));
  const storm = w.code >= 95 ? 1 : 0;
  const dark = clamp(smooth(0.05, 3, wet) * 0.75 + smooth(0.8, 1, cover) * 0.22 + storm * 0.25);

  let amb = ambient(sun, height, haze);
  const nightSky: Vec3 = scale([0.2, 0.36, 0.88], 4.2e-4 * (0.15 + 0.85 * night));
  const glow: Vec3 = scale([1, 0.6, 0.36], 5e-4 * night * (0.6 + 1.4 * cover));
  amb = [0, 1, 2].map((k) => amb[k] + nightSky[k] * 0.8 + glow[k] * 0.35 + moonLight * amb[k]) as Vec3;
  if (moonLight > 0) amb = amb.map((v, k) => v + [0.05, 0.08, 0.15][k] * SUN * moonLight * 0.5) as Vec3;

  // whichever body lights the scene
  const bySun = s.el > -0.09;
  const lightEl = bySun ? sun[1] : moon[1];
  const strength = bySun ? SUN : SUN * moonLight;
  const low = scale(transmittance(Math.max(2.2, height + 1), lightEl, haze), strength);
  const high = scale(transmittance(9, lightEl, haze), strength);
  const direct = scale(transmittance(height + 0.3, lightEl, haze), strength * smooth(-0.01, 0.06, lightEl));

  const skyLum = luminance(amb) * (1 - 0.35 * cover * day) + luminance(direct) * 0.012;
  const base = Math.max(height + 0.9, height + 1.7 - 0.7 * smooth(0.6, 1, cover));
  const toEast = Math.sin(((w.windDir + 180) * Math.PI) / 180);

  // under a closed deck the light arrives scattered, grey and almost even
  const deck = 0.92 * cover * cover;
  const greyLum = luminance(amb) * 0.95 + luminance(direct) * 0.05;
  const grey: Vec3 = scale([0.95, 1, 1.07], greyLum);
  const ambientLight = mix(amb, grey, deck);
  const air: Vec3 = scale(mix([0.95, 1, 1.07], [1, 0.97, 0.95], 0.5 * smooth(0.3, 0.02, s.el) * day), luminance(ambientLight) * (1.25 - 0.55 * dark));

  return {
    sun,
    sunEl: s.el,
    moon,
    moonEl: m.el,
    moonPhase: m.phase,
    moonLight,
    moonFace: (0.28 + 2.1 * (1 - smooth(-0.15, 0.08, s.el))) / exposureFor(skyLum),
    height,
    haze,
    exposure: exposureFor(skyLum),
    night: nightSky,
    glow,
    sunDisk: scale(transmittance(height + 0.05, sun[1], haze), SUN * smooth(-0.02, 0, s.el)),
    key: mix(direct, [luminance(direct), luminance(direct), luminance(direct)], 0.22),
    keyDir: bySun ? sun : moon,
    cloudLow: low,
    cloudHigh: high,
    ambient: ambientLight,
    air,
    fog: groundFog(w),
    cover,
    cirrus: w.high,
    dark,
    base,
    top: base + 1.3 + 1.5 * smooth(0.2, 0.9, cover) + storm * 2,
    wind: drift,
    reach,
    rain: smooth(0, 5, w.rain) * 0.9 + (w.rain > 0.05 ? 0.1 : 0),
    snow: smooth(0, 2, w.snow) * 0.8 + (w.snow > 0.03 ? 0.2 : 0),
    slant: clamp((w.wind / 90) * Math.sign(toEast || 1), -0.6, 0.6),
    snowline: Math.max(0, w.freezing - 350),
    white: smooth(3, -1, w.temp) * smooth(0.02, 0.4, w.snow),
    city: smooth(0.02, -0.12, s.el) * 0.016,
    starsOn: night * 0.03 * (1 - 0.45 * moonUp),
    sidereal: siderealTime(time, place.lon),
    latitude: (place.lat * Math.PI) / 180,
    flash: 0,
    flashDir: [0, 0.3, 1],
    dusk: smooth(-0.16, -0.02, s.el) * smooth(0.26, 0.06, s.el),
    settle: 0.9,
  };
}
