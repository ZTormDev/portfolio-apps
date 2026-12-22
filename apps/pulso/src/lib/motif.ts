import { DEGREES, TONAL, type Step } from "@/engine/song";

/** Drawing of the cloth, one number for each crossing of threads: 0 ground, 1 to 9 the tracks, 10 the accent, 11 a shade of the ground. */
export const PER_STEP = 12;
export const WARPS = PER_STEP * 16;
export const HEIGHTS = [8, 5, 5, 3, 3, 5, 7, 7, 11];
const GAP = 1;
export const TOPS = HEIGHTS.map((_, i) => HEIGHTS.slice(0, i).reduce((s, h) => s + h + GAP, 1));
/** Picks of thread in a bar. */
export const PICKS = HEIGHTS.reduce((s, h) => s + h + GAP, 1);

const HALF = { 1: [0, 1, 2, 4, 4, 2, 1, 0], 2: [1, 2, 4, 6, 6, 4, 2, 1], 3: [2, 4, 6, 6, 6, 6, 4, 2] } as Record<number, number[]>;
const FORMS: ((x: number, y: number, v: number) => number)[] = [
  // lozenge
  (x, y, v) => (Math.abs(x - 5.5) < HALF[v][y] ? (v === 3 && y > 2 && y < 5 && Math.abs(x - 5.5) < 2 ? 2 : 1) : 0),
  // cross
  (x, y, v) => (Math.abs(Math.abs(x - 5.5) - Math.abs(y - 2) * 2.2) < (v === 1 ? 0.9 : v === 2 ? 1.6 : 2.3) ? 1 : 0),
  // three hands
  (x, y, v) => (x % 4 > 0 && x % 4 < 3 && (v > 1 || (y > 0 && y < 4)) ? (v === 3 && y === 2 ? 2 : 1) : 0),
  // grain
  (x, y, v) => (Math.abs(x - 5.5) + Math.abs(y - 1) * 2 < (v === 1 ? 1.1 : v === 2 ? 2.8 : 4.2) ? 1 : 0),
  // spool
  (x, y, v) => (x > 0 && x < 11 && (y === 1 || x < 1 + v || x > 10 - v) ? 1 : 0),
  // stair
  (x, y, v) => (Math.abs(x - 5.5) < 1 + y * (v === 1 ? 0.8 : 1.25) ? (v === 3 && y === 4 ? 2 : 1) : 0),
];

/** Calls `put` for every painted crossing of a step; x counts from the start of the step, y from the top of its row. */
export function motif(track: number, s: Pick<Step, "v" | "n" | "len" | "r">, put: (x: number, y: number, c: number) => void) {
  if (!s.v) return;
  const h = HEIGHTS[track];
  const color = (k: number) => (k === 2 ? 10 : track + 1);
  if (track < TONAL) {
    const f = FORMS[track];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < PER_STEP; x++) {
        const w = PER_STEP / s.r;
        const k = f(s.r === 1 ? x : Math.floor(((x % w) + 0.5) * s.r), y, s.v);
        if (k) put(x, y, color(k));
      }
    return;
  }
  const long = s.len * PER_STEP;
  const t = 1 - s.n / (DEGREES - 1);
  if (track === 6) {
    const c = lineAt(6, s.n);
    for (let x = 0; x < long - 2; x++) for (let y = c - (s.v > 1 ? 1 : 0); y <= c + (s.v > 2 ? 1 : 0); y++) if (s.r === 1 || x % (PER_STEP / s.r) < PER_STEP / s.r - 1) put(x, y, x < 2 && s.v > 1 ? 10 : 7);
  } else if (track === 7) {
    const c = 2 + Math.round(t * 2);
    for (let x = 0; x < long - 1; x++) for (let y = c - 2; y <= c + 2; y++) if ((y - c) % 2 === 0 ? s.v > 1 || y === c : x % 6 === 0 || x === 1) put(x, y, 8);
  } else {
    const c = lineAt(8, s.n);
    const size = s.v + 1.2;
    for (let x = 0; x < Math.max(PER_STEP, long) - 1; x++)
      for (let y = Math.max(0, c - 3); y <= Math.min(h - 1, c + 3); y++) {
        const d = Math.abs(x - 4.5) / 1.45 + Math.abs(y - c);
        if (d < size) put(x, y, d < 1.1 && s.v > 1 ? 10 : 9);
        else if (y === c && x > 4 && s.len > 1) put(x, y, 9);
      }
  }
}

/** Height at which a tune draws its line. */
export const lineAt = (track: number, n: number) => {
  const t = 1 - n / (DEGREES - 1);
  return track === 6 ? 1 + Math.round(t * 4) : 2 + Math.round(t * 6);
};

/** Quiet stripes between the tracks and a border at both ends of the bar. */
export function ground(put: (x: number, y: number, c: number) => void) {
  for (let x = 0; x < WARPS; x++) {
    TOPS.forEach((y, i) => i && (x + i * 2) % 6 < 3 && put(x, y - 1, 11));
    if (x % 4 < 2) put(x, 0, 10);
    if (x % 4 > 1) put(x, PICKS - 1, 10);
  }
}

const LETTERS: Record<string, string[]> = {
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
};
/** The name, woven across the whole width with a border above and below. */
export function title(put: (x: number, y: number, c: number) => void) {
  const word = "PULSO";
  const cell = 6;
  const rise = 7;
  const wide = 5 * cell;
  const gap = Math.floor((WARPS - word.length * wide) / word.length);
  const top = Math.floor((PICKS - 7 * rise) / 2);
  Array.from(word).forEach((ch, i) =>
    LETTERS[ch].forEach((row, r) =>
      Array.from(row).forEach((on, k) => {
        if (on !== "#") return;
        for (let x = 0; x < cell; x++) for (let y = 0; y < rise; y++) put(Math.floor(gap / 2) + i * (wide + gap) + k * cell + x, top + r * rise + y, i % 2 ? 4 : 1);
      }),
    ),
  );
  for (let x = 0; x < WARPS; x++)
    for (let y = 0; y < 4; y++) {
      const z = Math.abs((x % 8) - 3.5) < 1 + y ? 1 : 0;
      if (!z) continue;
      put(x, 2 + y, 5);
      put(x, PICKS - 3 - y, 5);
    }
}
