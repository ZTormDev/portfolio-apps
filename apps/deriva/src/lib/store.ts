import { create } from "zustand";
import type { Hour } from "@/draw/palette";
import type { Engine, Phase, Rival } from "@/game/engine";
import { type Note, pack, type Result, type Tape } from "@/game/race";
import { goalsOf, HOURS, stageOf, STAGES } from "@/game/stages";
import type { Lang } from "./i18n";

export type Best = { time: number; points: number };
export type Shown = Note & { id: number };
export type Outcome = Result & { stage: string; hour: Hour; medal: number; scoreMedal: number; newTime: boolean; newPoints: boolean; assisted: boolean; before: Best | null };
type State = {
  lang: Lang; phase: Phase; paused: boolean; stage: string; hour: Hour; livery: string; rival: Rival; muted: boolean; best: Record<string, Best>; notes: Shown[]; outcome: Outcome | null; cinema: boolean; view: string | null; auto: boolean;
};
/** Records only count for the car they were set with: a new number here starts them again. */
const FEEL = 2, KEY = "deriva:v1", GHOST = `deriva:ghost${FEEL}:`, read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* Private mode or no room: the run still counts on screen. */ } };
const old = typeof window === "undefined" ? null : read<Partial<State> & { feel?: number }>(KEY), query = typeof window === "undefined" ? null : new URLSearchParams(location.search);

export const useGame = create<State>()(() => ({
  lang: query?.get("lang") === "en" ? "en" : "es", phase: "title", paused: false,
  stage: STAGES.some((s) => s.id === old?.stage) ? old!.stage! : "primeras", hour: HOURS.includes(old?.hour as Hour) ? old!.hour! : "tarde", livery: old?.livery ?? "cordillera", rival: old?.rival ?? "pilot", muted: old?.muted ?? false, best: (old?.feel === FEEL && old.best) || {}, notes: [], outcome: null, cinema: false, view: null, auto: false,
}));
const set = useGame.setState, get = useGame.getState;
/** Snow has its own records: the car grips far less. */
export const slot = (stage: string, hour: Hour) => `${stage}:${hour === "nieve" ? "snow" : "dry"}`;
const save = () => { const { stage, hour, livery, rival, muted, best } = get(); write(KEY, { feel: FEEL, stage, hour, livery, rival, muted, best }); };

let engine: Engine | null = null, ids = 0;
export const attach = (e: Engine | null) => { engine = e; if (e) { const s = get(); e.setHour(s.hour); e.setLivery(s.livery); e.sound.mute(s.muted); set({ phase: "title", paused: false, notes: [], outcome: null }); } };
export const pick = (v: Partial<Pick<State, "stage" | "hour" | "livery" | "rival">>) => { set(v); if (v.hour) engine?.setHour(v.hour); if (v.livery) engine?.setLivery(v.livery); save(); };
export const speak = (lang: Lang) => { set({ lang }); const u = new URL(location.href); if (lang === "en") u.searchParams.set("lang", "en"); else u.searchParams.delete("lang"); history.replaceState(null, "", u); };
export const start = (watch = false) => { const { stage, hour, livery } = get(), rival = watch ? "none" : get().rival; set({ notes: [], outcome: null, paused: false, cinema: false, auto: watch }); engine?.start({ watch, stage: stageOf(stage), hour, livery, rival, ghost: rival === "ghost" ? read<Tape>(GHOST + slot(stage, hour)) : null }); };
export const next = () => { const i = STAGES.findIndex((s) => s.id === get().stage); set({ stage: STAGES[(i + 1) % STAGES.length].id }); save(); start(); };
export const home = () => { set({ notes: [], outcome: null, paused: false, cinema: false }); engine?.title(); };
export const pause = (p: boolean) => { const { phase } = get(); if (phase !== "run" && phase !== "count") return; set({ paused: p }); engine?.pause(p); };
export const mute = () => { const m = !get().muted; set({ muted: m }); engine?.sound.mute(m); save(); };
export const cinema = (c: boolean) => set({ cinema: c });
let viewOff = 0;
export const turnCamera = () => { if (!engine || get().phase === "title" || get().phase === "done") return; set({ view: engine.nextView() }); clearTimeout(viewOff); viewOff = window.setTimeout(() => set({ view: null }), 1100); };
export const toggleAuto = () => { if (engine && get().phase === "run") set({ auto: engine.toggleAuto() }); };
export const rescue = () => engine?.rescue();

export const onPhase = (phase: Phase) => set({ phase });
export const onNote = (n: Note) => { const id = ++ids; set((s) => ({ notes: [...s.notes.filter((o) => o.kind !== n.kind || n.kind === "curve").slice(-3), { ...n, id }] })); setTimeout(() => set((s) => ({ notes: s.notes.filter((o) => o.id !== id) })), n.kind === "curve" ? 3200 : 1900); };
export const onDone = (r: Result, tape: Tape, assisted: boolean) => {
  const { stage, hour, best } = get(), k = slot(stage, hour), before = best[k] ?? null, goals = goalsOf(stage, hour), newTime = !assisted && (!before || r.time < before.time), newPoints = !assisted && (!before || r.points > before.points);
  const medal = goals.time.findIndex((t) => r.time <= t), scoreMedal = goals.score.findIndex((p) => r.points >= p);
  if (newTime) write(GHOST + k, pack(tape));
  set({ outcome: { ...r, stage, hour, medal, scoreMedal, newTime, newPoints, assisted, before }, notes: [], best: assisted ? best : { ...best, [k]: { time: Math.min(r.time, before?.time ?? Infinity), points: Math.max(r.points, before?.points ?? 0) } } }); save();
};
export const onPress = (p: "reset" | "camera" | "pause" | "mute" | "ok" | "auto") => {
  const { phase, paused, cinema: film } = get();
  if (p === "mute") mute();
  else if (p === "camera") turnCamera();
  else if (p === "auto") { if (phase !== "run") return false; toggleAuto(); }
  else if (p === "reset") { if (phase === "run" && !paused) rescue(); }
  else if (p === "pause") { if (phase === "done") { if (film) cinema(false); else return false; } else if (phase === "title") return false; else pause(!paused); }
  else if (phase === "title") { if (document.activeElement instanceof HTMLElement && document.activeElement.matches("a, button:not([data-pick])")) return false; start(); }
  else if (paused) { if (document.activeElement?.matches("button")) return false; pause(false); }
  else if (phase === "done") { if (document.activeElement?.matches("a, button")) return false; start(); }
  return true;
};
