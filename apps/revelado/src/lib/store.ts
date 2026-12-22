import { create } from "zustand";
import * as db from "./db";
import type { View } from "./engine/engine";
import { NEUTRAL, isNeutral } from "./params";
import { readExif, SAMPLES, decode, isPhoto, isRaw, type Decoded, type Tones } from "./photos";
import type { Edit, Lang, Photo, RingId } from "./types";

export type Tool = "none" | "crop" | "burn";
export type Brush = { mode: "dodge" | "burn"; stops: number; radius: number; edges: boolean };
export type Histogram = { r: Uint32Array; g: Uint32Array; b: Uint32Array; l: Uint32Array };

type State = {
  lang: Lang;
  photos: Photo[];
  id: string;
  /** edit of the photo on the easel; the rest wait in `edits` */
  edit: Edit;
  edits: Record<string, Edit>;
  past: Edit[];
  future: Edit[];
  tones: Tones | null;
  tool: Tool;
  brush: Brush;
  view: View | null;
  /** before/after line as a fraction of the stage, or null */
  split: number | null;
  zone: number | null;
  warn: boolean;
  strip: RingId | null;
  ring: RingId;
  histogram: Histogram | null;
  /** thumbnails of edited photos, as object URLs */
  thumbs: Record<string, string>;
  busy: "loading" | "raw" | null;
  problem: "format" | "webgl" | null;
  /** counts loaded photos: the print re-emerges from the paper each time */
  opened: number;
  clipboard: Edit | null;
  /** locked proportion of the crop frame, or null */
  ratio: number | null;

  set: (s: Partial<State>) => void;
  /** Applies a change. Consecutive changes with the same key are one step of the history. */
  change: (fn: (e: Edit) => Edit, key?: string) => void;
  undo: () => void;
  redo: () => void;
  open: (id: string) => void;
  add: (files: File[]) => Promise<void>;
  remove: (id: string) => void;
  restore: () => Promise<void>;
};

let lastKey = "";
let lastTime = 0;
export const useLab = create<State>((set, get) => ({
  lang: "es",
  photos: SAMPLES,
  id: SAMPLES[0].id,
  edit: NEUTRAL,
  edits: {},
  past: [],
  future: [],
  tones: null,
  tool: "none",
  brush: { mode: "burn", stops: 0.7, radius: 0.08, edges: true },
  view: null,
  split: null,
  zone: null,
  warn: false,
  strip: null,
  ring: "exposure",
  histogram: null,
  thumbs: {},
  busy: "loading",
  problem: null,
  opened: 0,
  clipboard: null,
  ratio: null,

  set: (s) => set(s),
  change: (fn, key = "") => {
    const { edit, past, id, edits } = get();
    const next = fn(edit);
    if (next === edit) return;
    const now = performance.now();
    const joins = key !== "" && key === lastKey && now - lastTime < 700 && past.length > 0;
    lastKey = key;
    lastTime = now;
    set({ edit: next, edits: { ...edits, [id]: next }, past: joins ? past : [...past.slice(-80), edit], future: [] });
  },
  undo: () => {
    const { past, future, edit, id, edits } = get();
    if (!past.length) return;
    lastKey = "";
    const back = past[past.length - 1];
    set({ edit: back, edits: { ...edits, [id]: back }, past: past.slice(0, -1), future: [edit, ...future] });
  },
  redo: () => {
    const { past, future, edit, id, edits } = get();
    if (!future.length) return;
    lastKey = "";
    set({ edit: future[0], edits: { ...edits, [id]: future[0] }, past: [...past, edit], future: future.slice(1) });
  },
  open: (id) => {
    const { edits, id: now } = get();
    if (id === now) return;
    lastKey = "";
    set({ id, edit: edits[id] ?? NEUTRAL, past: [], future: [], tool: "none", strip: null, split: null, view: null, zone: null, busy: "loading", problem: null });
  },
  add: async (files) => {
    const good = files.filter(isPhoto);
    if (!good.length) {
      if (files.length) set({ problem: "format" });
      return;
    }
    let first = "";
    for (const file of good) {
      set({ busy: isRaw(file.name) ? "raw" : "loading", problem: null });
      try {
        const d = await decode(file, file.name, 8192);
        const small = d.thumb ?? file;
        const exif = { ...(await readExif(file)), ...stripEmpty(d.exif) };
        const id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const row = { id, name: file.name, width: d.width, height: d.height, exif, raw: isRaw(file.name), blob: file, small, added: Date.now() };
        files_.set(id, file);
        await db.savePhoto(row);
        set((s) => ({ photos: [...s.photos, { id, name: file.name, width: d.width, height: d.height, exif, raw: row.raw, thumb: URL.createObjectURL(small) }] }));
        // the first one goes straight to the easel, so it is not decoded twice
        if (!first) ready = { id, decoded: d };
        else if ("image" in d.source) d.source.image.close();
        first ||= id;
      } catch {
        set({ problem: "format" });
      }
    }
    if (first) get().open(first);
    else set({ busy: null });
  },
  remove: (id) => {
    const { photos, id: now } = get();
    const i = photos.findIndex((p) => p.id === id);
    if (i < 0 || photos[i].url) return;
    const rest = photos.filter((p) => p.id !== id);
    set({ photos: rest });
    files_.delete(id);
    void db.dropPhoto(id);
    if (now === id) get().open(rest[Math.max(0, i - 1)].id);
  },
  restore: async () => {
    const [photos, saved] = await Promise.all([db.allPhotos(), db.allEdits()]);
    const edits = Object.fromEntries(saved.map((s) => [s.id, s.edit]));
    const thumbs = Object.fromEntries(saved.filter((s) => s.small).map((s) => [s.id, URL.createObjectURL(s.small!)]));
    for (const p of photos) files_.set(p.id, p.blob);
    set((s) => ({
      photos: [...SAMPLES, ...photos.map((p) => ({ id: p.id, name: p.name, width: p.width, height: p.height, exif: p.exif, raw: p.raw, thumb: URL.createObjectURL(p.small) }))],
      edits: { ...edits, ...s.edits },
      edit: s.edits[s.id] ?? edits[s.id] ?? s.edit,
      thumbs,
    }));
  },
}));

let ready: { id: string; decoded: Decoded } | null = null;
export async function load(photo: Photo, limit: number): Promise<Decoded> {
  const mine = ready?.id === photo.id ? ready.decoded : null;
  ready = null;
  return mine ?? decode(await bytesOf(photo), photo.name, limit);
}

const files_ = new Map<string, Blob>();
const stripEmpty = <T extends object>(o?: T) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;

async function bytesOf(photo: Photo): Promise<Blob> {
  const mine = files_.get(photo.id);
  if (mine) return mine;
  const r = await fetch(photo.url!);
  if (!r.ok) throw new Error(String(r.status));
  return r.blob();
}

/** Saves the edit, and its thumbnail, a moment after the last change. */
let timer = 0;
export function remember(id: string, edit: Edit, thumb: () => Promise<Blob | null>) {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    if (isNeutral(edit)) {
      void db.dropEdit(id);
      useLab.setState((s) => ({ thumbs: Object.fromEntries(Object.entries(s.thumbs).filter(([k]) => k !== id)) }));
      return;
    }
    const small = await thumb();
    void db.saveEdit({ id, edit, small });
    if (small) {
      const old = useLab.getState().thumbs[id];
      useLab.setState((s) => ({ thumbs: { ...s.thumbs, [id]: URL.createObjectURL(small) } }));
      if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
    }
  }, 500);
}
