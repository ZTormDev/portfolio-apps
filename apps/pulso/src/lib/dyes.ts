import type { Lang } from "./i18n";

/** Wool colours for a cloth: the ground, one thread for each track and one for the accents. */
export type Dye = { name: Record<Lang, string>; warp: string; weft: string; threads: string[]; accent: string };
export const DYES: Dye[] = [
  { name: { es: "Cochinilla", en: "Cochineal" }, warp: "#8f0f27", weft: "#b8142f", threads: ["#f6ead2", "#1a2a66", "#f79db3", "#f7ab1f", "#f2622a", "#2f9d95", "#1f0f17", "#8fc6e0", "#ffd45c"], accent: "#f6ead2" },
  { name: { es: "Añil", en: "Indigo" }, warp: "#131f52", weft: "#1b2d74", threads: ["#f4ecdc", "#e5452f", "#f39fb4", "#86bfe6", "#f4ecdc", "#e9a11c", "#070b1f", "#d8304a", "#ffd257"], accent: "#ffd257" },
  { name: { es: "Nogal", en: "Walnut" }, warp: "#3a2218", weft: "#53301f", threads: ["#ecdcc0", "#c7421f", "#e79a5a", "#d8b26a", "#ecdcc0", "#5f8f86", "#160b07", "#e2a93b", "#f2ede2"], accent: "#c7421f" },
  { name: { es: "Gualda", en: "Weld" }, warp: "#d4900c", weft: "#efae1b", threads: ["#1b1a24", "#c51f33", "#fff3d2", "#1f3f8f", "#c51f33", "#0f7268", "#1b1a24", "#e0532a", "#1f3f8f"], accent: "#fff3d2" },
  { name: { es: "Musgo", en: "Moss" }, warp: "#123f33", weft: "#1a5746", threads: ["#f3ead4", "#f0632f", "#f3a2b2", "#c9d86a", "#f3ead4", "#f2ae27", "#071a15", "#e14a5c", "#ffdc6b"], accent: "#f0632f" },
  { name: { es: "Crudo", en: "Undyed" }, warp: "#d6cdb9", weft: "#e9e2d0", threads: ["#c41c35", "#1c2f73", "#ee7f95", "#26242b", "#ea6424", "#1d8a80", "#26242b", "#3f7fb8", "#e29a12"], accent: "#26242b" },
];
export const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
};
/** Reads well on top of this colour. */
export const onTop = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return r * 0.3 + g * 0.59 + b * 0.11 > 0.55 ? "#17151c" : "#ffffff";
};
