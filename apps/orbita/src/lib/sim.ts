/**
 * Simulation clock + satellite position buffers, shared by the WebGL scene (read every frame)
 * and the React UI (subscribes to coarse changes only). Kept outside React on purpose:
 * 15k positions × 60 fps must not go through state.
 */
import type { SatMeta } from "./catalog";

// ------------------------------- clock -------------------------------
type ClockState = { warp: number; paused: boolean };
let anchorReal = Date.now();
let anchorSim = anchorReal;
let state: ClockState = { warp: 1, paused: false };
const clockListeners = new Set<() => void>();
const emitClock = () => clockListeners.forEach((l) => l());

export const simNow = () => (state.paused ? anchorSim : anchorSim + (Date.now() - anchorReal) * state.warp);
export const clockState = () => state;
/** How far the simulation is from the real clock, in ms. */
export const simOffset = () => simNow() - Date.now();
export const subscribeClock = (cb: () => void) => {
  clockListeners.add(cb);
  return () => clockListeners.delete(cb);
};
function reanchor(next: Partial<ClockState>, sim = simNow()) {
  anchorSim = sim;
  anchorReal = Date.now();
  state = { ...state, ...next };
  emitClock();
}
export const setWarp = (warp: number) => reanchor({ warp, paused: false });
export const togglePause = () => reanchor({ paused: !state.paused });
export const resetToNow = () => reanchor({ warp: 1, paused: false }, Date.now());

// ------------------------- satellite buffers -------------------------
type Window = { t0: number; t1: number; a: Float32Array; b: Float32Array };

export const sats = {
  meta: [] as SatMeta[],
  current: null as Window | null,
  next: null as Window | null,
  version: 0, // bumps when `current` changes so the scene re-uploads attributes
};

let worker: Worker | null = null;
let pending = false;
let requestId = 0;
let resyncId = -1;

/** Wall-clock seconds covered by one worker step; shorter at high warp so the linear interpolation stays on the orbit. */
const stepMs = () => (state.warp >= 300 ? 250 : state.warp >= 60 ? 500 : 1000) * Math.max(1, state.warp);

export function startWorker(text: string, onMeta: (meta: SatMeta[]) => void) {
  worker?.terminate();
  worker = new Worker(new URL("./sat.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === "meta") {
      sats.meta = msg.meta;
      onMeta(msg.meta);
      request(simNow(), true);
    } else if (msg.type === "pos") {
      pending = false;
      const win: Window = { t0: msg.t0, t1: msg.t1, a: msg.a, b: msg.b };
      if (msg.id === resyncId || !sats.current) {
        sats.current = win;
        sats.next = null;
        sats.version++;
      } else {
        sats.next = win;
      }
    }
  };
  worker.postMessage({ type: "init", text });
}

function request(from: number, resync = false) {
  if (!worker) return;
  pending = true;
  const id = ++requestId;
  if (resync) resyncId = id;
  worker.postMessage({ type: "step", id, t0: from, t1: from + stepMs() });
}

/** Called every frame by the scene: swaps windows, prefetches the next one and returns the interpolation factor. */
export function tickSats(now: number): number {
  const cur = sats.current;
  if (!cur) return 0;
  if (sats.next && now >= sats.next.t0) {
    sats.current = sats.next;
    sats.next = null;
    sats.version++;
    return tickSats(now);
  }
  const span = cur.t1 - cur.t0;
  const outOfRange = now < cur.t0 - 1 || now > cur.t1 + span; // seek, reset or warp change
  if (outOfRange && !pending) request(now, true);
  else if (!pending && !sats.next && now > cur.t0 + span * 0.25 && !state.paused) request(cur.t1);
  return Math.min(1, Math.max(0, (now - cur.t0) / span));
}

/** Current interpolated position of satellite `i` (scene units), or null before the first step. */
export function satPosition(i: number, mix: number): [number, number, number] | null {
  const cur = sats.current;
  if (!cur) return null;
  const k = i * 3;
  return [
    cur.a[k] + (cur.b[k] - cur.a[k]) * mix,
    cur.a[k + 1] + (cur.b[k + 1] - cur.a[k + 1]) * mix,
    cur.a[k + 2] + (cur.b[k + 2] - cur.a[k + 2]) * mix,
  ];
}
