import { blank, rest, STEPS, TRACKS, type Knobs, type Pattern, type Song, type Step, type TrackId } from "./song";

/** Drums: `X` accent, `x` normal, `o` soft, `?` half the time, 2 to 4 rolls, `.` rest. */
const beat = (s: string): Step[] =>
  Array.from(s.replace(/\s/g, "").padEnd(STEPS, "."), (c) => {
    const v = "?234".includes(c) ? 2 : ({ X: 3, x: 2, o: 1 } as Record<string, number>)[c] ?? 0;
    return { ...rest(), v, p: c === "?" ? 2 : 0, r: "234".includes(c) ? Number(c) : 1 };
  });

/** Notes: degree of the scale, `-` holds it, `'` accent, `,` soft, `~` slides in, `?` half the time. */
const tune = (s: string): Step[] => {
  const out: Step[] = [];
  let last: Step | null = null;
  for (const t of s.trim().split(/\s+/)) {
    const step = rest();
    if (t === "-" && last) last.len++;
    else if (t === ".") last = null;
    else {
      step.n = parseInt(t.replace("~", ""), 10);
      step.v = t.includes("'") ? 3 : t.includes(",") ? 1 : 2;
      step.g = t.startsWith("~");
      step.p = t.includes("?") ? 2 : 0;
      last = step;
    }
    out.push(step);
  }
  while (out.length < STEPS) out.push(rest());
  return out;
};

type Parts = Partial<Record<TrackId, string>>;
const pattern = (p: Parts): Pattern => TRACKS.map((t) => (p[t] ? (/^(bass|chord|lead)$/.test(t) ? tune : beat)(p[t]) : Array.from({ length: STEPS }, rest)));
const make = (s: Omit<Song, "patterns" | "mute" | "knobs"> & { parts: Parts[]; knobs: Record<TrackId, Knobs> }): Song => {
  const { parts, knobs, ...song } = s;
  const patterns = Array.from({ length: 4 }, (_, i) => (parts[i] ? pattern({ ...parts[0], ...parts[i] }) : blank()));
  return { ...song, patterns, knobs: TRACKS.map((t) => knobs[t]), mute: TRACKS.map(() => false) };
};

/** Original patterns, one for each dye. Knobs: four of the sound, volume, echo, hall. */
export const PRESETS: Song[] = [
  make({
    name: "Marea", bpm: 121, swing: 0.22, root: 5, scale: 0, dye: 0,
    master: { pump: 0.62, tape: 0.3, filter: 0.5, echo: 0.5, hall: 0.55 },
    knobs: {
      kick: [0.34, 0.42, 0.4, 0.3, 0.8, 0, 0], snare: [0.5, 0.3, 0.6, 0.5, 0.5, 0, 0.2], clap: [0.4, 0.36, 0.5, 0.4, 0.56, 0.1, 0.34],
      hat: [0.6, 0.3, 0.35, 0.4, 0.44, 0, 0.05], open: [0.52, 0.32, 0.4, 0.4, 0.42, 0, 0.12], perc: [0.42, 0.34, 0.2, 0.3, 0.4, 0.34, 0.3],
      bass: [0.36, 0.34, 0.34, 0.2, 0.66, 0, 0], chord: [0.42, 0.05, 0.36, 0.55, 0.58, 0.4, 0.42], lead: [0.26, 0.2, 0.5, 0.3, 0.42, 0.55, 0.45],
    },
    parts: [
      { kick: "X...X...X...X...", clap: "....x.......x...", hat: "o.oxo.o.o.oxo.oo", open: "..x...x...x...x.", perc: "...o..x....o..x.", bass: "0 . . 0 . . 0' . . 0 . . 5 . 6 .", chord: "0 - . 0 . . 0 - . . . 5 - . . .", lead: "7 . . . . 9 . . . . 8 . . . 7, ." },
      { bass: "3 . . 3 . . 3' . . 3 . . 4 . ~2 .", chord: "3 - . 3 . . 3 - . . . 4 - . . .", lead: "9 . . 8 . . 7 . . . 5 . . . . ." },
      { kick: "X...X...X..xX..x", hat: "oxoxoxoxoxoxox22", clap: "....x..o....x.o.", lead: "7 . 9 . 11' . 9 . 8 . 7 . 8, . 4 ." },
    ],
  }),
  make({
    name: "Andén", bpm: 132, swing: 0.06, root: 4, scale: 3, dye: 1,
    master: { pump: 0.7, tape: 0.55, filter: 0.5, echo: 0.66, hall: 0.68 },
    knobs: {
      kick: [0.3, 0.5, 0.46, 0.55, 0.84, 0, 0.03], snare: [0.3, 0.2, 0.7, 0.6, 0.4, 0, 0.3], clap: [0.3, 0.42, 0.7, 0.4, 0.44, 0.2, 0.5],
      hat: [0.7, 0.2, 0.5, 0.6, 0.4, 0, 0.05], open: [0.62, 0.34, 0.55, 0.6, 0.4, 0, 0.1], perc: [0.2, 0.42, 0.55, 0.5, 0.46, 0.5, 0.4],
      bass: [0.32, 0.72, 0.28, 0, 0.6, 0.06, 0], chord: [0.36, 0.02, 0.3, 0.7, 0.52, 0.66, 0.6], lead: [0.6, 0.62, 0.3, 0, 0.34, 0.7, 0.6],
    },
    parts: [
      { kick: "X...X...X...X...", clap: "............x...", hat: "o.ooo.ooo.ooo.oo", open: "..x...x...x...x.", perc: "x..x..o..x..x.o.", bass: "0 0 . 0 0, . 0' ~1 . 0 0 . 0 . 7 .", chord: "0 - . . . . . . . . . . . . . .", lead: ". . . 7 . . . . . . 8? . . . . ." },
      { bass: "0 0 . 1 0, . 0' ~7 . 0 3 . ~1 . 0 .", perc: "x..x..o..x..x2o.", chord: "1 - . . . . . . . . 0 . . . . .", lead: ". . . 7 . . . 8 . . . . 11' . . ." },
      { kick: "X...X...X...X.xx", hat: "xoxoxoxoxoxoxo33", clap: "....x.......x..x", bass: "0' . 0 . ~7 . 0 0' . ~1 0 . 3 ~1 0 ." },
    ],
  }),
  make({
    name: "Azotea", bpm: 94, swing: 0, root: 9, scale: 0, dye: 4,
    master: { pump: 0.4, tape: 0.36, filter: 0.5, echo: 0.42, hall: 0.4 },
    knobs: {
      kick: [0.36, 0.36, 0.44, 0.4, 0.82, 0, 0], snare: [0.62, 0.22, 0.5, 0.6, 0.66, 0.05, 0.16], clap: [0.55, 0.28, 0.4, 0.5, 0.4, 0.2, 0.3],
      hat: [0.66, 0.18, 0.5, 0.4, 0.36, 0, 0], open: [0.6, 0.3, 0.5, 0.4, 0.34, 0, 0.1], perc: [0.62, 0.2, 0.1, 0.5, 0.42, 0.2, 0.2],
      bass: [0.3, 0.2, 0.5, 0.5, 0.7, 0, 0], chord: [0.34, 0.2, 0.5, 0.6, 0.48, 0.16, 0.4], lead: [0.36, 0.4, 0.34, 0.1, 0.5, 0.45, 0.3],
    },
    parts: [
      { kick: "X...x...X...x...", snare: "...x..x....x..x.", clap: "......o.......o.", hat: "o.o.o.o.o.o.o.oo", perc: "..o....x..o....x", bass: "0 - - 0 . . 0 . 5 - - 5 . . 6 .", chord: "0 - - - - - - . 5 - - - - - - .", lead: "7 . 9 . 8 . 7 . . . 4 . 7 . . ." },
      { bass: "3 - - 3 . . 3 . 4 - - 4 . . 4 .", chord: "3 - - - - - - . 4 - - - - - - .", lead: "10 . 9 . 7 . 9 . . . 8 . 6 . 7, ." },
      { hat: "oxoxoxoxoxoxo333", open: "......x.......x.", lead: "7' 7 . 9 . 8 7 . 11 . 9 8 . 7 . ." },
    ],
  }),
  make({
    name: "Patio", bpm: 92, swing: 0.1, root: 2, scale: 0, dye: 3,
    master: { pump: 0.12, tape: 0.34, filter: 0.5, echo: 0.3, hall: 0.36 },
    knobs: {
      kick: [0.44, 0.3, 0.26, 0.25, 0.7, 0, 0.04], snare: [0.8, 0.12, 0.4, 0.7, 0.42, 0, 0.2], clap: [0.6, 0.2, 0.3, 0.4, 0.36, 0, 0.2],
      hat: [0.5, 0.3, 0.92, 0.2, 0.48, 0, 0.05], open: [0.45, 0.24, 0.9, 0.2, 0.34, 0, 0.1], perc: [0.34, 0.36, 0.06, 0.6, 0.6, 0.06, 0.2],
      bass: [0.24, 0.12, 0.5, 0.35, 0.74, 0, 0], chord: [0.5, 0.04, 0.12, 0.3, 0.52, 0.08, 0.24], lead: [0.46, 0.22, 0.24, 0.75, 0.52, 0.22, 0.28],
    },
    parts: [
      { kick: "X.......x.......", snare: "......o.......o.", hat: "X.xxX.xxX.xxX.xx", perc: "..x...xx..x...X.", bass: "0 - . . 4 . 7 . 0 - . . 4 . 7 .", chord: ". . 0 . . . 0 . . . 0 . . . 0 .", lead: "7 . 7 . 9 . 8 7 . 4 . . 7 - . ." },
      { bass: "3 - . . 0 . 3 . 4 - . . 1 . 4 .", chord: ". . 3 . . . 3 . . . 4 . . . 4 .", lead: "10 . 9 . 7 . 5 . 8 . 6 . 4 - . ." },
      { perc: "x.xxx.xxx.xxX2X2", lead: "7 7 9 7 11' . 9 . 8 8 7 6 7 - - ." },
    ],
  }),
  make({
    name: "Bodega", bpm: 86, swing: 0.62, root: 0, scale: 2, dye: 2,
    master: { pump: 0.26, tape: 0.62, filter: 0.42, echo: 0.3, hall: 0.34 },
    knobs: {
      kick: [0.4, 0.3, 0.32, 0.5, 0.86, 0, 0.02], snare: [0.38, 0.32, 0.56, 0.35, 0.78, 0, 0.16], clap: [0.3, 0.3, 0.6, 0.2, 0.36, 0, 0.3],
      hat: [0.4, 0.24, 0.6, 0.3, 0.42, 0, 0.04], open: [0.4, 0.3, 0.6, 0.3, 0.32, 0, 0.1], perc: [0.7, 0.14, 0.3, 0.1, 0.34, 0.1, 0.3],
      bass: [0.2, 0.12, 0.7, 0.3, 0.8, 0, 0], chord: [0.34, 0.1, 0.46, 0.7, 0.56, 0.1, 0.36], lead: [0.18, 0.2, 0.52, 0.5, 0.46, 0.34, 0.4],
    },
    parts: [
      { kick: "X......x..X.....", snare: "....X.......X..o", hat: "x.x.x.xxx.x.x.x.", perc: "..........o.....", bass: "0 - - . . . . 0 . . 3 - - . 2 .", chord: "0 - - - - - . . . . 3 - - - . .", lead: "9 . . 8 . 7 . . . . . . 5 . 7 ." },
      { kick: "X..x...x..X..o..", bass: "5 - - . . . . 5 . . 4 - - . 1 .", chord: "5 - - - - - . . . . 4 - - - . .", lead: ". . 9 . 11 . . 9 . . 8 - - . . ." },
      { hat: "x.xxx.x2x.xxx.x.", open: "......x.........", lead: "7 . 9 . 11' - . 9 . 8 . 7 . 5 . ." },
    ],
  }),
  make({
    name: "Autopista", bpm: 106, swing: 0, root: 9, scale: 0, dye: 5,
    master: { pump: 0.46, tape: 0.42, filter: 0.5, echo: 0.55, hall: 0.6 },
    knobs: {
      kick: [0.36, 0.4, 0.34, 0.45, 0.8, 0, 0.02], snare: [0.3, 0.56, 0.6, 0.35, 0.76, 0, 0.5], clap: [0.4, 0.4, 0.5, 0.4, 0.4, 0, 0.5],
      hat: [0.62, 0.2, 0.4, 0.5, 0.38, 0, 0.05], open: [0.55, 0.4, 0.4, 0.5, 0.36, 0, 0.14], perc: [0.24, 0.6, 0.1, 0.8, 0.5, 0.1, 0.4],
      bass: [0.34, 0.24, 0.24, 0, 0.66, 0, 0], chord: [0.46, 0.3, 0.7, 0.85, 0.56, 0.16, 0.5], lead: [0.3, 0.22, 0.3, 0.2, 0.46, 0.5, 0.42],
    },
    parts: [
      { kick: "X...X...X...X...", snare: "....X.......X...", hat: "x.o.x.o.x.o.x.oo", open: "..............x.", bass: "0 0 0' 0 0 0 0' 0 5 5 5' 5 5 5 6' 6", chord: "0 - - - - - - - 5 - - - - - 6 -", lead: "7 9 11 9 7 9 11 9 5 7 9 7 5 7 9 8" },
      { bass: "3 3 3' 3 3 3 3' 3 4 4 4' 4 4 4 4' 4", chord: "3 - - - - - - - 4 - - - - - - -", lead: "7 10 8 10 7 10 8 10 8 11 9 11 8 11 9 6" },
      { snare: "....X.......X.x2", perc: "..........x.x.X.", lead: "11' - . 9 - . 7 . 8' - . 9 - . 4 ." },
    ],
  }),
];
