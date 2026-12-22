/** Data shared by the page, the audio worklet and the links. */
export const STEPS = 16;
export const TRACKS = ["kick", "snare", "clap", "hat", "open", "perc", "bass", "chord", "lead"] as const;
export type TrackId = (typeof TRACKS)[number];
export const TONAL = 6; // tracks from here on play notes
export const DEGREES = 12;
export const CHANCE = [1, 0.75, 0.5, 0.25];

export type Step = {
  /** 0 off, 1 soft, 2 normal, 3 accent */
  v: number;
  /** degree of the scale, 0 to 11 */
  n: number;
  /** length in steps */
  len: number;
  /** index in CHANCE */
  p: number;
  /** strikes inside the step, 1 to 4 */
  r: number;
  /** slides from the note before */
  g: boolean;
};
export type Pattern = Step[][];
/** Four of the sound, then volume, echo and hall; all from 0 to 1. */
export type Knobs = number[];
export type Master = { pump: number; tape: number; filter: number; echo: number; hall: number };
export type Song = {
  name: string;
  bpm: number;
  swing: number;
  /** semitones above C */
  root: number;
  scale: number;
  dye: number;
  patterns: Pattern[];
  knobs: Knobs[];
  master: Master;
  mute: boolean[];
};

export const SCALES = [
  [0, 2, 3, 5, 7, 8, 10], // minor
  [0, 2, 4, 5, 7, 9, 11], // major
  [0, 2, 3, 5, 7, 9, 10], // dorian
  [0, 1, 3, 5, 7, 8, 10], // phrygian
  [0, 3, 5, 7, 10], // minor pentatonic
];
export const note = (scale: number, degree: number) => {
  const s = SCALES[scale];
  return s[((degree % s.length) + s.length) % s.length] + 12 * Math.floor(degree / s.length);
};

export const rest = (): Step => ({ v: 0, n: 0, len: 1, p: 0, r: 1, g: false });
export const blank = (): Pattern => TRACKS.map(() => Array.from({ length: STEPS }, rest));
export const isBlank = (p: Pattern) => p.every((t) => t.every((s) => !s.v));
