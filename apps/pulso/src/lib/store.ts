import { create } from "zustand";
import { PRESETS } from "@/engine/presets";
import { blank, isBlank, rest, STEPS, TONAL, type Master, type Song, type Step } from "@/engine/song";
import type { Lang } from "./i18n";
import { vary } from "./vary";

export type State = {
  lang: Lang;
  song: Song;
  /** pattern on the paper */
  view: number;
  /** pattern being woven */
  live: number;
  track: number;
  /** last stitch touched, for the small settings */
  step: number | null;
  playing: boolean;
  chain: boolean;
  rec: boolean;
  past: Song[];
  future: Song[];
  busy: "wav" | "cloth" | null;
  said: "shared" | "noAudio" | null;
};
export const useLoom = create<State>(() => ({
  lang: "es", song: structuredClone(PRESETS[0]), view: 0, live: 0, track: 8, step: null, playing: false, chain: false, rec: false, past: [], future: [], busy: null, said: null,
}));
const { getState: get, setState: set } = useLoom;

let last = { key: "", at: 0 };
/** Changes the song and remembers how it was. Changes with the same key in a row count as one. */
export function edit(change: (s: Song) => void, key = "") {
  const { song, past } = get();
  const next = structuredClone(song);
  change(next);
  const now = performance.now();
  const same = key && key === last.key && now - last.at < 900;
  last = { key, at: now };
  set({ song: next, past: same ? past : [...past.slice(-60), song], future: [] });
}
export function undo() {
  const { past, future, song } = get();
  if (past.length) set({ song: past[past.length - 1], past: past.slice(0, -1), future: [song, ...future] });
}
export function redo() {
  const { past, future, song } = get();
  if (future.length) set({ song: future[0], past: [...past, song], future: future.slice(1) });
}

export const load = (song: Song) => {
  const { song: old, past } = get();
  set({ song: structuredClone(song), past: [...past.slice(-60), old], future: [], view: 0, step: null });
};
export const setStep = (track: number, step: number, v: Partial<Step>, key = "") => edit((s) => Object.assign(s.patterns[get().view][track][step], v), key);
export const wipeStep = (track: number, step: number, key = "") => edit((s) => void (s.patterns[get().view][track][step] = rest()), key);
export const setKnob = (track: number, k: number, v: number) => edit((s) => void (s.knobs[track][k] = v), `k${track}-${k}`);
export const setMaster = (k: keyof Master | "swing", v: number) => edit((s) => void (k === "swing" ? (s.swing = v) : (s.master[k] = v)), `m${k}`);
export const setBpm = (v: number) => edit((s) => void (s.bpm = Math.max(50, Math.min(200, Math.round(v)))), "bpm");
export const choose = (track: number) => set((s) => (s.track === track ? s : { track, step: null }));
export const setMute = (track: number) => edit((s) => void (s.mute[track] = !s.mute[track]), "");
export const setSolo = (track: number) =>
  edit((s) => {
    const alone = s.mute.every((m, i) => (i === track ? !m : m));
    s.mute = s.mute.map((_, i) => (alone ? false : i !== track));
  });
export const doVary = () => edit((s) => void (s.patterns[get().view] = vary(s.patterns[get().view])));
export const doClear = () => edit((s) => void (s.patterns[get().view] = blank()));

/** Goes to a pattern. An empty one starts as a copy of the one in sight, ready to change. */
export function turnTo(i: number) {
  const { song, view } = get();
  if (isBlank(song.patterns[i]) && i !== view) edit((s) => void (s.patterns[i] = structuredClone(s.patterns[view])));
  set({ view: i, step: null });
}

/** Writes what was played by hand on the nearest stitch. */
export function write(track: number, step: number, degree: number) {
  edit((s) => void (s.patterns[get().live][track][((step % STEPS) + STEPS) % STEPS] = { ...rest(), v: 2, n: track < TONAL ? 0 : degree }), "rec");
}
