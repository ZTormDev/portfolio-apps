// The painted signs that come with the editor. Every one is made of the same items you can draw.
import { knot, type Knot, move, mul, turn } from "./geo";
import { baseStyle, baseVine, baseWord, type Doc, type Echo, type Item, type Shape, type Style, type Vine, type Word } from "./model";

type Some = Partial<Style>;
const flat: Some = { light: 0, shade: 0, depth: 0 };
/** A smooth line through a few points. */
export const way = (...p: [number, number][]): { k: Knot[]; closed: boolean }[] => [{
  closed: false,
  k: p.map(([x, y], i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], la = Math.hypot(x - a[0], y - a[1]), lb = Math.hypot(b[0] - x, b[1] - y);
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    return knot(x, y, (-tx / l) * la * 0.38, (-ty / l) * la * 0.38, (tx / l) * lb * 0.38, (ty / l) * lb * 0.38);
  }),
}];
function kit(tag: string, axis: Echo) {
  let n = 0;
  const base = (name: string, style: Some, echo: Echo | null) => ({ id: `${tag}${n++}`, name, rot: 0, echo, style: { ...baseStyle, ...style } });
  return {
    vine: (name: string, p: [number, number][], vine: Partial<Vine>, style: Some, echo: Echo | null = axis): Item => ({ ...base(name, style, echo), kind: "vine", subs: way(...p), vine: { ...baseVine, ...vine } }),
    stroke: (name: string, p: [number, number][], style: Some, echo: Echo | null = axis): Item => ({ ...base(name, style, echo), kind: "path", subs: way(...p) }),
    shape: (name: string, x: number, y: number, shape: Shape, style: Some, echo: Echo | null = null, a = 0): Item => ({ ...base(name, style, echo), rot: a, kind: "shape", m: mul(move(x, y), turn(a)), shape }),
    word: (name: string, x: number, y: number, word: Partial<Word>, style: Some, a = 0): Item => ({ ...base(name, style, null), rot: a, kind: "word", m: mul(move(x, y), turn(a)), word: { ...baseWord, ...word } }),
  };
}
const lock = (i: Item): Item => ({ ...i, locked: true });
const inGroup = (group: string, ...items: Item[]) => items.map((i) => ({ ...i, group }));

function main(es: boolean): Item[] {
  const { vine, shape, word } = kit("m", { n: 1, mirror: true, x: 800, y: 500, a: Math.PI / 2 });
  const mirror: Echo = { n: 1, mirror: true, x: 800, y: 500, a: Math.PI / 2 };
  const gold: Some = { fill: null, line: "#ffc61a", width: 7, light: 0.7, shade: 0.6, depth: 3 };
  return [
    lock(shape(es ? "Marco" : "Frame", 800, 500, { type: "rect", w: 1600, h: 1000, r: 78, corner: "scoop" }, { ...flat, fill: "#d3122a", fill2: "#8c0f2c" })),
    lock(shape(es ? "Fondo" : "Ground", 800, 500, { type: "rect", w: 1500, h: 900, r: 78, corner: "scoop" }, { ...flat, fill: "#1c2370", fill2: "#120f33" })),
    lock(shape(es ? "Filete dorado" : "Gold line", 800, 500, { type: "rect", w: 1500, h: 900, r: 78, corner: "scoop" }, gold)),
    lock(shape(es ? "Filete celeste" : "Blue line", 800, 500, { type: "rect", w: 1462, h: 862, r: 78, corner: "scoop" }, { ...gold, line: "#6cc7ee", width: 3, depth: 0 })),
    ...inGroup(es ? "Volutas" : "Scrolls",
      vine(es ? "Verde de abajo" : "Lower green", [[700, 868], [540, 846], [370, 868], [220, 800]], { size: 25, seed: 2, leaves: 0.7, branch: 0 }, { fill: "#0b7a4b", fill2: "#b7e23c" }),
      vine(es ? "Turquesa de arriba" : "Upper turquoise", [[740, 178], [610, 140], [470, 160], [380, 130], [280, 150]], { size: 23, seed: 12, leaves: 0.72, branch: 0 }, { fill: "#0a7f8c", fill2: "#a9f0e4" }),
      vine(es ? "Rosada" : "Pink", [[215, 640], [150, 540], [140, 420], [190, 320]], { size: 20, seed: 8, leaves: 0.6, both: true, branch: 0 }, { fill: "#c21f6b", fill2: "#ff9fba" }),
      vine(es ? "Naranja grande" : "Large orange", [[690, 768], [580, 758], [430, 772], [310, 690], [272, 540]], { size: 33, seed: 7, leaves: 0.75, branch: 0 }, { fill: "#e8380d", fill2: "#ffc61a" }),
    ),
    word(es ? "Palabra" : "Word", 800, 600, { text: "Trazo", font: "caprasimo", size: 330, swell: 0.12 }, { fill: "#ffffff", fill2: "#ffc61a", line: "#6d0a22", width: 7, depth: 30, cast: "#d3122a", light: 0.9, shade: 0.7 }),
    ...inGroup(es ? "Cinta" : "Ribbon",
      shape(es ? "Cinta" : "Ribbon", 800, 745, { type: "band", w: 560, h: 82, arc: 0.1, tails: 1.3 }, { fill: "#8edcf7", fill2: "#ffffff", line: "#1e7fd6", depth: 9 }),
      word(es ? "Lema" : "Motto", 800, 766, { text: es ? "pintado a pulso" : "painted freehand", font: "sansita", size: 58, arc: 0.072 }, { ...flat, fill: "#1c2370", fill2: null }),
    ),
    ...inGroup(es ? "Flores" : "Flowers",
      shape(es ? "Flor lateral" : "Side flower", 650, 235, { type: "flower", w: 130, h: 130, petals: 5, rows: 2, seed: 4 }, { fill: "#ff8a00", fill2: "#ffe27a", line: "#d3122a" }, mirror),
      shape(es ? "Rosa" : "Rose", 800, 215, { type: "flower", w: 210, h: 210, petals: 6, rows: 3, seed: 2 }, { fill: "#d3122a", fill2: "#ff8ba0", line: "#ffd21f" }),
    ),
  ];
}
/** The board behind the windscreen of a Santiago bus. */
function bus(es: boolean): Item[] {
  const { vine, shape, word } = kit("b", { n: 1, mirror: true, x: 800, y: 430, a: Math.PI / 2 });
  const plain: Some = { ...flat, fill2: null };
  return [
    lock(shape(es ? "Tabla" : "Board", 800, 430, { type: "rect", w: 1600, h: 860, r: 34, corner: "round" }, { ...flat, fill: "#ffffff", fill2: "#f3f1ea" })),
    lock(shape(es ? "Borde negro" : "Black edge", 800, 430, { type: "rect", w: 1552, h: 812, r: 22, corner: "round" }, { ...flat, fill: null, line: "#15131a", width: 10 })),
    ...inGroup(es ? "Recorrido" : "Route",
      shape(es ? "Número, fondo" : "Number, ground", 262, 262, { type: "rect", w: 400, h: 390, r: 52, corner: "scoop" }, { ...flat, fill: "#15131a", fill2: null, depth: 14, cast: "#d3122a" }),
      word("401", 262, 338, { text: "401", font: "ranchers", size: 236 }, { fill: "#ffe13a", fill2: "#ff9d0a", line: null, depth: 9, cast: "#d3122a", light: 0.8, shade: 0.6 }),
    ),
    word("Alameda", 1030, 336, { text: "Alameda", font: "bowlby", size: 194, swell: 0.5 }, { fill: "#ff4a1c", fill2: "#d3122a", line: "#ffffff", width: 7, depth: 22, cast: "#1c2370", light: 0.9, shade: 0.6 }),
    ...inGroup(es ? "Paradas" : "Stops",
      shape(es ? "Franja" : "Stripe", 800, 556, { type: "rect", w: 1490, h: 126, r: 30, corner: "scoop" }, { ...flat, fill: "#1e7fd6", fill2: "#1f2f9e" }),
      word("Providencia", 410, 588, { text: "Providencia", font: "londrina", size: 104 }, { ...plain, fill: "#ffffff", depth: 7, cast: "#15131a", light: 0 }),
      shape(es ? "Estrella" : "Star", 758, 556, { type: "star", w: 76, h: 76, points: 5, deep: 0.55, soft: 0 }, { fill: "#ffe13a", fill2: "#ff9d0a", depth: 5, cast: "#15131a" }),
      word("Estación Central", 1160, 588, { text: "Estación Central", font: "londrina", size: 104 }, { ...plain, fill: "#ffe13a", depth: 7, cast: "#15131a", light: 0 }),
    ),
    word("Ñuñoa", 800, 772, { text: "Ñuñoa", font: "sansita", size: 158, swell: 0.1 }, { fill: "#3fb950", fill2: "#0b7a4b", line: null, depth: 11, cast: "#ffd21f", light: 0.9, shade: 0.6 }),
    vine(es ? "Volutas" : "Scrolls", [[545, 770], [450, 722], [350, 730], [250, 768], [165, 752]], { size: 18, seed: 3, leaves: 0.7, branch: 0, curl: 0.45, beads: 0 }, { fill: "#e0307a", fill2: "#ff9d0a", line: "#1e7fd6", depth: 4 }),
  ];
}
/** Everything here is drawn once and repeated around the centre. */
function rosette(es: boolean): Item[] {
  const turn = (n: number, mirror = true): Echo => ({ n, mirror, x: 700, y: 700, a: Math.PI / 2 }), { vine, shape, stroke } = kit("r", turn(8));
  const at = (deg: number, r: number): [number, number] => [700 + Math.sin((deg * Math.PI) / 180) * r, 700 - Math.cos((deg * Math.PI) / 180) * r];
  return [
    lock(shape(es ? "Orilla" : "Rim", 700, 700, { type: "star", w: 1400, h: 1400, points: 16, deep: 0.07, soft: 0.9 }, { ...flat, fill: "#ffc61a", fill2: "#f4511e" })),
    lock(shape(es ? "Fondo" : "Ground", 700, 700, { type: "oval", w: 1262, h: 1262 }, { ...flat, fill: "#0c5a4a", fill2: "#06322f" })),
    lock(shape(es ? "Filete" : "Line", 700, 700, { type: "oval", w: 1262, h: 1262 }, { fill: null, line: "#ffffff", width: 7, light: 0, shade: 0.5, depth: 4 })),
    vine(es ? "Voluta de afuera" : "Outer scroll", [at(1, 352), at(7, 400), at(12, 455), at(9, 505)], { size: 20, seed: 3, curl: 0.8, leaves: 0.75, branch: 0, beads: 0.5 }, { fill: "#d3122a", fill2: "#ff9d0a", depth: 5 }),
    vine(es ? "Voluta de adentro" : "Inner scroll", [at(22.5, 262), at(15, 330), at(14, 390), at(19, 440)], { size: 17, seed: 6, leaves: 0.62, curl: 0.7, branch: 0, beads: 0 }, { fill: "#0f8f9c", fill2: "#c8fff4", depth: 4 }),
    stroke(es ? "Pétalo largo" : "Long petal", [at(0, 175), at(7, 240), at(0, 330)], { fill: "#e0307a", fill2: "#ffd0dc", width: 34, tip: "gota", depth: 5 }),
    shape(es ? "Perla" : "Bead", ...at(22.5, 585), { type: "oval", w: 34, h: 34 }, { fill: "#ffffff", fill2: "#ffd21f", depth: 4 }, turn(8, false)),
    shape(es ? "Flor chica" : "Small flower", ...at(0, 545), { type: "flower", w: 100, h: 100, petals: 5, rows: 1, seed: 3 }, { fill: "#ff8fa8", fill2: "#ffffff", line: "#ffd21f", depth: 4 }, turn(8, false)),
    shape(es ? "Rosa del centro" : "Centre rose", 700, 700, { type: "flower", w: 380, h: 380, petals: 8, rows: 4, seed: 9 }, { fill: "#d3122a", fill2: "#ff8a5c", line: "#ffd21f", depth: 9 }),
  ];
}
/** The sign every neighbourhood has. */
function bread(es: boolean): Item[] {
  const { vine, shape, word } = kit("p", { n: 1, mirror: true, x: 600, y: 750, a: Math.PI / 2 }), mirror: Echo = { n: 1, mirror: true, x: 600, y: 750, a: Math.PI / 2 };
  return [
    lock(shape(es ? "Tabla" : "Board", 600, 750, { type: "rect", w: 1200, h: 1500, r: 90, corner: "scoop" }, { ...flat, fill: "#0f8f9c", fill2: "#0a4a6b" })),
    lock(shape(es ? "Filete" : "Line", 600, 750, { type: "rect", w: 1128, h: 1428, r: 90, corner: "scoop" }, { fill: null, line: "#ffe13a", width: 9, light: 0.6, shade: 0.5, depth: 4 })),
    shape(es ? "Sol" : "Sun", 600, 560, { type: "star", w: 1010, h: 1010, points: 24, deep: 0.13, soft: 0 }, { fill: "#ffe13a", fill2: "#ff8a00", light: 0, shade: 0.4, depth: 12, cast: "#063a4a" }),
    ...inGroup(es ? "Letras" : "Letters",
      word("Hay", 600, 400, { text: "Hay", font: "sansita", size: 230, arc: 0.06 }, { fill: "#ffffff", fill2: null, line: "#8c0f2c", width: 7, depth: 13, cast: "#8c0f2c", light: 0, shade: 0.3 }),
      word("Pan", 600, 700, { text: "Pan", font: "bowlby", size: 372, swell: 0.16 }, { fill: "#ff5a2a", fill2: "#d3122a", line: "#ffffff", width: 9, depth: 28, cast: "#6d0a22", light: 0.9, shade: 0.7 }),
      word("Amasado", 600, 900, { text: "amasado", font: "sansita", size: 214, arc: -0.08 }, { fill: "#ffffff", fill2: "#ffe9a8", line: "#8c0f2c", width: 7, depth: 16, cast: "#8c0f2c", light: 0, shade: 0.5 }),
    ),
    vine(es ? "Espigas" : "Wheat", [[560, 1390], [400, 1360], [230, 1290], [150, 1120]], { size: 28, seed: 2, leaves: 0.95, branch: 0, beads: 0.3 }, { fill: "#c9791a", fill2: "#ffe13a", depth: 6 }),
    ...inGroup(es ? "Cinta" : "Ribbon",
      shape(es ? "Cinta" : "Ribbon", 600, 1170, { type: "band", w: 640, h: 128, arc: -0.1, tails: 0.9 }, { fill: "#ff8fa8", fill2: "#ffffff", line: "#d3122a", depth: 10 }),
      word("Calentito", 600, 1204, { text: "calentito", font: "oleo", size: 108, arc: -0.066 }, { ...flat, fill: "#8c0f2c", fill2: null }),
    ),
    shape(es ? "Flores" : "Flowers", 210, 190, { type: "flower", w: 190, h: 190, petals: 6, rows: 2, seed: 5 }, { fill: "#e0307a", fill2: "#ffb3c7", line: "#ffe13a", depth: 7 }, mirror),
    shape(es ? "Flor de abajo" : "Lower flower", 600, 1360, { type: "flower", w: 170, h: 170, petals: 7, rows: 3, seed: 8 }, { fill: "#d3122a", fill2: "#ff8ba0", line: "#ffe13a", depth: 7 }),
  ];
}
export const SAMPLES: { id: string; es: string; en: string; make: (es: boolean) => Item[] }[] = [
  { id: "trazo", es: "Trazo", en: "Trazo", make: main },
  { id: "pan", es: "Pan amasado", en: "Homemade bread", make: bread },
  { id: "micro", es: "Micro 401", en: "Bus 401", make: bus },
  { id: "roseton", es: "Rosetón", en: "Rosette", make: rosette },
];
export const sampleDoc = (id: string, es: boolean): Doc => {
  const s = SAMPLES.find((x) => x.id === id) ?? SAMPLES[0];
  return { id: s.id, name: es ? s.es : s.en, items: s.make(es), light: -2.2, at: 0 };
};
