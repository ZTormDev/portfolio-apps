// Low-precision solar and lunar ephemeris (Meeus / Astronomical Almanac), good to a fraction of a degree.
const R = Math.PI / 180;

export type AltAz = { az: number; el: number }; // radians; azimuth clockwise from north

const daysJ2000 = (ms: number) => ms / 86400_000 + 2440587.5 - 2451545;

function equatorial(lon: number, lat: number, d: number) {
  const e = (23.439 - 3.6e-7 * d) * R;
  return {
    ra: Math.atan2(Math.sin(lon) * Math.cos(e) - Math.tan(lat) * Math.sin(e), Math.cos(lon)),
    dec: Math.asin(Math.sin(lat) * Math.cos(e) + Math.cos(lat) * Math.sin(e) * Math.sin(lon)),
  };
}

/** Local sidereal time in radians. */
export const siderealTime = (ms: number, lonDeg: number) => (280.46061837 + 360.98564736629 * daysJ2000(ms) + lonDeg) * R;

function horizontal(ra: number, dec: number, lst: number, latDeg: number): AltAz {
  const h = lst - ra;
  const phi = latDeg * R;
  return {
    el: Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h)),
    az: Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(h)),
  };
}

function sunLongitude(d: number) {
  const g = (357.529 + 0.98560028 * d) * R;
  return (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
}

/** Atmospheric refraction lifts objects near the horizon by about half a degree. */
const refract = (el: number) => (el > -0.02 ? el + (0.0002967 / Math.tan(el + 0.00312536 / (el + 0.08901179))) : el);

export function sunPosition(ms: number, lat: number, lon: number): AltAz {
  const d = daysJ2000(ms);
  const { ra, dec } = equatorial(sunLongitude(d), 0, d);
  const p = horizontal(ra, dec, siderealTime(ms, lon), lat);
  return { az: p.az, el: refract(p.el) };
}

export function moonPosition(ms: number, lat: number, lon: number): AltAz & { phase: number; lit: number } {
  const d = daysJ2000(ms);
  const L = (218.316 + 13.176396 * d) * R;
  const M = (134.963 + 13.064993 * d) * R;
  const F = (93.272 + 13.22935 * d) * R;
  const D = (297.85 + 12.190749 * d) * R;
  const Ms = (357.529 + 0.98560028 * d) * R;
  const l = L + (6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) - 0.186 * Math.sin(Ms)) * R;
  const b = (5.128 * Math.sin(F) + 0.281 * Math.sin(M + F) + 0.278 * Math.sin(M - F)) * R;
  const { ra, dec } = equatorial(l, b, d);
  const p = horizontal(ra, dec, siderealTime(ms, lon), lat);
  const el = p.el - 0.9507 * R * Math.cos(p.el); // topocentric parallax
  const elong = l - sunLongitude(d);
  const phase = (((elong / (2 * Math.PI)) % 1) + 1) % 1; // 0 new, 0.5 full
  return { az: p.az, el: refract(el), phase, lit: (1 - Math.cos(elong)) / 2 };
}

export type Vec3 = [number, number, number];
/** x east, y up, z north */
export const direction = ({ az, el }: AltAz): Vec3 => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
