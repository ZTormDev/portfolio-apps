// Enamel colours. Lights and shades are mixed in OKLCH so they keep the hue of the paint.
type Lab = [number, number, number];
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLab(hex: string): Lab {
  const n = parseInt(hex.slice(1, 7), 16), r = lin(((n >> 16) & 255) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function toHex([L, a, b]: Lab) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + c.map((v) => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, v)))) * 255).toString(16).padStart(2, "0")).join("");
}
export const mix = (a: string, b: string, t: number) => {
  const p = toLab(a), q = toLab(b);
  return toHex([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
};
const memo = new Map<string, string>();
/** Moves the lightness by `d` (−1 to 1). Darks turn the way painters shade: yellow to orange, green to blue, red to wine. */
export function tone(hex: string, d: number) {
  const key = hex + d, hit = memo.get(key);
  if (hit) return hit;
  const [L, a, b] = toLab(hex), C = Math.hypot(a, b), deg = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const lean = C < 0.02 || d > 0 ? 0 : deg > 45 && deg < 115 ? -62 : deg >= 115 && deg < 175 ? 36 : deg <= 45 || deg > 340 ? -14 : 8;
  const h = ((deg + lean * Math.abs(d)) * Math.PI) / 180, l = d < 0 ? L * (1 + d * 0.92) : L + (1 - L) * d, c = d < 0 ? C * (1 + d * 0.16) : C * (1 - d * 0.75);
  const out = toHex([l, Math.cos(h) * c, Math.sin(h) * c]);
  if (memo.size > 4000) memo.clear();
  memo.set(key, out);
  return out;
}
export const light = (hex: string) => toLab(hex)[0];

/** The paint shelf. */
export const TINS: [string, string, string][] = [
  ["#ffffff", "Blanco", "White"], ["#f6ead0", "Marfil", "Ivory"], ["#ffd21f", "Amarillo cromo", "Chrome yellow"], ["#ff9d0a", "Naranjo", "Orange"],
  ["#f4511e", "Minio", "Red lead"], ["#d3122a", "Rojo bandera", "Flag red"], ["#8c0f2c", "Granate", "Maroon"], ["#ff8fa8", "Rosa", "Pink"],
  ["#e0307a", "Fucsia", "Fuchsia"], ["#7a2a8f", "Morado", "Purple"], ["#1f2f9e", "Azul ultramar", "Ultramarine"], ["#1e7fd6", "Azul cobalto", "Cobalt"],
  ["#6cc7ee", "Celeste", "Sky blue"], ["#12a5a0", "Turquesa", "Turquoise"], ["#0b5b45", "Verde botella", "Bottle green"], ["#2f9e44", "Verde pasto", "Grass green"],
  ["#a8d234", "Verde limón", "Lime"], ["#8a4b22", "Tabaco", "Tobacco"], ["#c9a227", "Oro", "Gold"], ["#15131a", "Negro", "Black"],
];
