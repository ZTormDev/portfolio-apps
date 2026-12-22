import type { Lang } from "./types";

/** One curve per channel: output at 0, ¼, ½, ¾ and 1 of the encoded input. */
type Curve = [number, number, number, number, number];
export type Film = {
  id: string;
  name: Record<Lang, string>;
  iso?: number;
  r: Curve;
  g: Curve;
  b: Curve;
  /** how much each dye layer sees of the other two; every row adds up to 1 */
  layers: [number, number, number, number, number, number, number, number, number];
  saturation: number;
  mono?: boolean;
  grain: number;
  halo: number;
  /** label printed on the cartridge */
  label: { ground: string; band: string; ink: string; cap: string };
};

const straight: Curve = [0, 0.25, 0.5, 0.75, 1];
const same: Film["layers"] = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const grey = (r: number, g: number, b: number): Film["layers"] => [r, g, b, r, g, b, r, g, b];

export const FILMS: Film[] = [
  { id: "none", name: { es: "Sin película", en: "No film" }, r: straight, g: straight, b: straight, layers: same, saturation: 1, grain: 0, halo: 0, label: { ground: "#8f8f8f", band: "#a5a5a5", ink: "#111", cap: "#6a6a6a" } },
  {
    id: "atacama",
    name: { es: "Atacama", en: "Atacama" },
    iso: 50,
    r: [0, 0.205, 0.53, 0.825, 1],
    g: [0.005, 0.185, 0.485, 0.785, 0.985],
    b: [0.025, 0.19, 0.45, 0.725, 0.945],
    layers: [1.08, -0.06, -0.02, -0.03, 1.05, -0.02, -0.02, -0.08, 1.1],
    saturation: 1.12,
    grain: 6,
    halo: 4,
    label: { ground: "#e2571e", band: "#f6c12d", ink: "#1b0f08", cap: "#c9c6bf" },
  },
  {
    id: "alerce",
    name: { es: "Alerce", en: "Alerce" },
    iso: 100,
    r: [0.035, 0.275, 0.55, 0.805, 0.99],
    g: [0.035, 0.255, 0.525, 0.785, 0.98],
    b: [0.045, 0.245, 0.49, 0.745, 0.945],
    layers: [0.94, 0.06, 0, 0.03, 0.94, 0.03, 0, 0.08, 0.92],
    saturation: 0.98,
    grain: 9,
    halo: 6,
    label: { ground: "#f3ead8", band: "#8d2b1d", ink: "#2a120c", cap: "#b9b5ac" },
  },
  {
    id: "litoral",
    name: { es: "Litoral", en: "Litoral" },
    iso: 200,
    r: [0.06, 0.27, 0.54, 0.8, 0.985],
    g: [0.075, 0.295, 0.555, 0.8, 0.98],
    b: [0.11, 0.33, 0.565, 0.785, 0.955],
    layers: [0.93, 0.07, 0, 0.03, 0.92, 0.05, 0.02, 0.1, 0.88],
    saturation: 0.93,
    grain: 12,
    halo: 8,
    label: { ground: "#1d8f9c", band: "#f4efe2", ink: "#04262b", cap: "#d4d2cb" },
  },
  {
    id: "chiloe",
    name: { es: "Chiloé", en: "Chiloé" },
    iso: 400,
    r: [0.035, 0.215, 0.475, 0.755, 0.965],
    g: [0.055, 0.255, 0.52, 0.785, 0.975],
    b: [0.065, 0.245, 0.475, 0.725, 0.92],
    layers: [0.9, 0.1, 0, 0.06, 0.9, 0.04, 0.02, 0.16, 0.82],
    saturation: 0.86,
    grain: 20,
    halo: 6,
    label: { ground: "#2c5a3a", band: "#d8d154", ink: "#f3f1dc", cap: "#8f948c" },
  },
  {
    id: "neon",
    name: { es: "Neón", en: "Neón" },
    iso: 800,
    r: [0.03, 0.2, 0.48, 0.81, 1],
    g: [0.035, 0.23, 0.5, 0.785, 0.98],
    b: [0.11, 0.335, 0.59, 0.82, 0.975],
    layers: [1.02, 0, -0.02, -0.02, 1, 0.02, 0, -0.04, 1.04],
    saturation: 1.05,
    grain: 26,
    halo: 55,
    label: { ground: "#15131f", band: "#ff3d7f", ink: "#f7f3ff", cap: "#7c7a86" },
  },
  {
    id: "plata",
    name: { es: "Plata", en: "Plata" },
    iso: 400,
    r: [0.015, 0.205, 0.51, 0.81, 0.99],
    g: [0.015, 0.205, 0.51, 0.81, 0.985],
    b: [0.018, 0.206, 0.507, 0.803, 0.97],
    layers: grey(0.3, 0.56, 0.14),
    saturation: 1,
    mono: true,
    grain: 24,
    halo: 4,
    label: { ground: "#d9d9d6", band: "#111111", ink: "#111", cap: "#efefec" },
  },
  {
    id: "carbon",
    name: { es: "Carbón", en: "Carbón" },
    iso: 3200,
    r: [0.02, 0.13, 0.49, 0.86, 0.985],
    g: [0.02, 0.13, 0.49, 0.86, 0.98],
    b: [0.022, 0.13, 0.485, 0.852, 0.965],
    layers: grey(0.58, 0.36, 0.06),
    saturation: 1,
    mono: true,
    grain: 62,
    halo: 10,
    label: { ground: "#161616", band: "#e8e8e4", ink: "#f2f2ee", cap: "#4a4a4a" },
  },
  {
    id: "cianotipo",
    name: { es: "Cianotipo", en: "Cyanotype" },
    r: [0.02, 0.08, 0.34, 0.7, 0.945],
    g: [0.12, 0.235, 0.485, 0.775, 0.95],
    b: [0.29, 0.44, 0.625, 0.81, 0.915],
    layers: grey(0.12, 0.38, 0.5),
    saturation: 1,
    mono: true,
    grain: 10,
    halo: 0,
    label: { ground: "#123a7c", band: "#f1ece0", ink: "#f1ece0", cap: "#9aa3b2" },
  },
];
export const FILM = Object.fromEntries(FILMS.map((f) => [f.id, f])) as Record<string, Film>;
