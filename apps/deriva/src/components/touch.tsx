"use client";

import { type PointerEvent, useEffect, useRef, useSyncExternalStore } from "react";
import type { Engine } from "@/game/engine";
import { words } from "@/lib/i18n";
import { pause, rescue, turnCamera, useGame } from "@/lib/store";

const coarse = () => matchMedia("(pointer: coarse)"), watch = (f: () => void) => { const m = coarse(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
/** True where the main pointer is a finger. */
export const useThumbs = () => useSyncExternalStore(watch, () => coarse().matches, () => false);
/** Thumb controls: slide to steer on the left, brakes on the right; the car accelerates by itself. */
export function Touch({ engine }: { engine: Engine }) {
  const on = useThumbs(), t = words[useGame((s) => s.lang)], knob = useRef<HTMLElement>(null), from = useRef<{ id: number; x: number } | null>(null);
  useEffect(() => { engine.hands.thumbs(on); return () => engine.hands.thumbs(false); }, [engine, on]);
  if (!on) return <button type="button" className="stop" aria-label={t.pause} title={t.pause} onClick={() => pause(true)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M6 4H10V20H6ZM14 4H18V20H14Z" fill="currentColor" /></svg></button>;
  const steer = (v: number) => { engine.hands.thumb({ steer: v }); if (knob.current) knob.current.style.transform = `translateX(${v * 36}px)`; };
  const pedal = (k: "hand" | "brake") => ({ onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); engine.hands.thumb({ [k]: true }); }, onPointerUp: () => { engine.hands.thumb({ [k]: false }); }, onPointerCancel: () => { engine.hands.thumb({ [k]: false }); } });
  return (
    <div className="thumbs">
      <div className="wheel" role="slider" aria-label={t.steer} aria-valuenow={0} aria-valuemin={-1} aria-valuemax={1} tabIndex={-1}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { id: e.pointerId, x: e.clientX }; }}
        onPointerMove={(e) => { const f = from.current; if (f?.id === e.pointerId) steer(Math.max(-1, Math.min(1, (e.clientX - f.x) / 58))); }}
        onPointerUp={() => { from.current = null; steer(0); }} onPointerCancel={() => { from.current = null; steer(0); }}><div><i ref={knob} /></div></div>
      <button type="button" className="brake" {...pedal("brake")}>{t.brake}</button><button type="button" className="hand" {...pedal("hand")}>{t.hand}</button>
      <div className="extra"><button type="button" aria-label={t.pause} onClick={() => pause(true)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M6 4H10V20H6ZM14 4H18V20H14Z" fill="currentColor" /></svg></button><button type="button" aria-label={t.camera} onClick={turnCamera}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.200"><path d="M3 7H8L10 4H14L16 7H21V19H3Z" /><circle cx="12" cy="13" r="3.500" /></svg></button><button type="button" aria-label={t.rescue} onClick={rescue}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.400"><path d="M5 12A7 7 0 1 0 8 6.300M8 2V7H13" /></svg></button></div>
    </div>
  );
}
