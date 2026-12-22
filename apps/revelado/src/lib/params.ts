import type { Crop, Edit, Lang, Mix, RingId } from "./types";

export type Ring = {
  id: RingId;
  group: "light" | "color" | "detail" | "print";
  name: Record<Lang, string>;
  min: number;
  max: number;
  step: number;
  base: number;
  /** degrees of rotation per unit */
  turn: number;
  /** distance between small ticks, and between engraved numbers */
  tick: number;
  mark: number;
  /** engraving colour of the negative and positive side */
  ink?: [string, string];
  /** values tried by the test strip, relative to the current one */
  spread: number;
};

const WHITE = "#e9e9e4";
const hundred = { min: -100, max: 100, step: 1, base: 0, turn: 1.15, tick: 5, mark: 25, spread: 25 };
const positive = { ...hundred, min: 0, turn: 2, tick: 5, mark: 20 };

export const RINGS: Ring[] = [
  { ...hundred, id: "exposure", group: "light", name: { es: "Exposición", en: "Exposure" }, min: -4, max: 4, step: 0.05, turn: 30, tick: 1 / 3, mark: 1, ink: [WHITE, "#f2a63b"], spread: 0.5 },
  { ...hundred, id: "contrast", group: "light", name: { es: "Contraste", en: "Contrast" } },
  { ...hundred, id: "highlights", group: "light", name: { es: "Altas luces", en: "Highlights" } },
  { ...hundred, id: "shadows", group: "light", name: { es: "Sombras", en: "Shadows" } },
  { ...hundred, id: "whites", group: "light", name: { es: "Blancos", en: "Whites" } },
  { ...hundred, id: "blacks", group: "light", name: { es: "Negros", en: "Blacks" } },
  { ...hundred, id: "temp", group: "color", name: { es: "Temperatura", en: "Temperature" }, ink: ["#7db4ff", "#f2a63b"] },
  { ...hundred, id: "tint", group: "color", name: { es: "Matiz", en: "Tint" }, ink: ["#79cf86", "#ee7fc4"] },
  { ...hundred, id: "vibrance", group: "color", name: { es: "Intensidad", en: "Vibrance" } },
  { ...hundred, id: "saturation", group: "color", name: { es: "Saturación", en: "Saturation" } },
  { ...hundred, id: "clarity", group: "detail", name: { es: "Claridad", en: "Clarity" } },
  { ...hundred, id: "texture", group: "detail", name: { es: "Textura", en: "Texture" } },
  { ...hundred, id: "dehaze", group: "detail", name: { es: "Neblina", en: "Dehaze" } },
  { ...positive, id: "sharpen", group: "detail", name: { es: "Enfoque", en: "Sharpening" } },
  { ...positive, id: "film", group: "print", name: { es: "Película", en: "Film" }, base: 100, spread: 20 },
  { ...positive, id: "grain", group: "print", name: { es: "Grano", en: "Grain" }, spread: 15 },
  { ...positive, id: "halo", group: "print", name: { es: "Halo", en: "Halation" }, spread: 15 },
  { ...hundred, id: "vignette", group: "print", name: { es: "Viñeta", en: "Vignette" } },
];
export const RING = Object.fromEntries(RINGS.map((r) => [r.id, r])) as Record<RingId, Ring>;

export const clampRing = (r: Ring, v: number) => {
  const s = Math.round(v / r.step) * r.step;
  return Math.max(r.min, Math.min(r.max, Math.round(s * 1000) / 1000));
};

export function format(r: Pick<Ring, "step" | "min">, v: number, lang: Lang) {
  const n = r.step < 1 ? v.toFixed(2) : String(Math.round(v));
  const sign = v > 0 && r.min < 0 ? "+" : "";
  return (sign + n).replace("-", "−").replace(".", lang === "es" ? "," : ".");
}

/** The eight colour families: OKLCH hue of the centre, and the patch printed on the card. */
export const HUES: { hue: number; patch: string; name: Record<Lang, string> }[] = [
  { hue: 27, patch: "#c8372d", name: { es: "Rojos", en: "Reds" } },
  { hue: 58, patch: "#dd7a27", name: { es: "Naranjas", en: "Oranges" } },
  { hue: 98, patch: "#e3c11d", name: { es: "Amarillos", en: "Yellows" } },
  { hue: 142, patch: "#3f9a43", name: { es: "Verdes", en: "Greens" } },
  { hue: 195, patch: "#1fa3a0", name: { es: "Cianes", en: "Cyans" } },
  { hue: 250, patch: "#2b6cc4", name: { es: "Azules", en: "Blues" } },
  { hue: 300, patch: "#7a4fb5", name: { es: "Violetas", en: "Violets" } },
  { hue: 350, patch: "#c2417f", name: { es: "Magentas", en: "Magentas" } },
];
export const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export const FULL: Crop = { cx: 0.5, cy: 0.5, w: 1, h: 1, angle: 0, turns: 0, flip: false };
const mix0: Mix[] = HUES.map(() => [0, 0, 0]);
export const NEUTRAL: Edit = {
  rings: Object.fromEntries(RINGS.map((r) => [r.id, r.base])) as Edit["rings"],
  zones: Array(11).fill(0),
  mix: mix0,
  stock: "none",
  crop: FULL,
  strokes: [],
};
export const isNeutral = (e: Edit) => JSON.stringify(e) === JSON.stringify(NEUTRAL);
