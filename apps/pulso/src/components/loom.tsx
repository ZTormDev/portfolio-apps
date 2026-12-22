"use client";

import { useEffect, useRef } from "react";
import { STEPS } from "@/engine/song";
import { sound } from "@/lib/audio";
import { Cloth, type Frame } from "@/lib/cloth/cloth";
import { PER_STEP, PICKS } from "@/lib/motif";
import { useLoom } from "@/lib/store";

const near = (a: number, b: number, dt: number, speed: number) => b + (a - b) * Math.exp(-dt * speed);

export function Loom() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shuttles = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = canvas.current!;
    const cloth = new Cloth(el);
    const box = el.parentElement!;
    const grid = document.getElementById("grid")!;
    const head = document.getElementById("head")!;
    const lamps = [...document.querySelectorAll<HTMLElement>("[data-lamp]")];
    const glow = new Float32Array(9);
    let frame: Frame = { x0: 0, warp: 4, pick: 3, base: 0, edge: 0 };
    let w = 1;
    const size = () => {
      const b = box.getBoundingClientRect();
      const g = grid.getBoundingClientRect();
      const warp = g.width / (STEPS * PER_STEP);
      const pick = Math.max(2, warp * 0.64);
      w = b.width;
      frame = { x0: g.left - b.left, warp, pick, edge: b.height, base: b.height - PICKS * pick - 14 };
      // enough pixels for the threads to look round, few enough to stay smooth
      cloth.size(b.width, b.height, Math.min(2.2, Math.max(1.5, devicePixelRatio * (b.width > 2200 ? 1 : 1.4))));
    };
    const FIRST = 9;
    const prepare = () => {
      const { song } = useLoom.getState();
      const used = song.patterns.filter((p) => p.some((t) => t.some((s) => s.v)));
      for (let b = 0; b < FIRST; b++) cloth.whole(b, used[(FIRST - 1 - b) % 4 < 2 ? 0 : Math.min(1, used.length - 1)] ?? song.patterns[0], song.mute);
      cloth.name(FIRST - 2);
      cloth.bar = FIRST;
      cloth.head = 0;
    };
    let base = FIRST;
    let at = 0;
    let step = 0;
    let started = false;
    const idle = () => cloth.bar * PICKS - (frame.edge - 30 - frame.base) / frame.pick;
    size();
    prepare();
    cloth.dye(useLoom.getState().song.dye);
    cloth.top = idle();

    let was = useLoom.getState();
    const off = useLoom.subscribe((s) => {
      if (s.song.dye !== was.song.dye) cloth.dye(s.song.dye);
      if (!s.playing && !started) {
        if (s.song.name !== was.song.name) prepare();
        else if (s.song.patterns !== was.song.patterns || s.view !== was.view) cloth.whole(cloth.bar - 1, s.song.patterns[s.view], s.song.mute);
      }
      was = s;
    });
    const watch = new ResizeObserver(size);
    watch.observe(box);
    watch.observe(grid);

    let id = 0;
    let last = 0;
    const tick = (ms: number) => {
      id = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (ms - last) / 1000);
      last = ms;
      const { playing, song, live } = useLoom.getState();
      const now = sound.now;
      const beat = 60 / song.bpm / 4;
      if (playing && !started) {
        started = true;
        base = cloth.bar;
        at = 0;
      }
      if (!playing && started) {
        started = false;
        if (cloth.head > 0) cloth.bar++;
        cloth.head = 0;
        head.style.opacity = "0";
      }
      while (started && sound.news.length && sound.news[0].when <= now) {
        const n = sound.news.shift()!;
        if (n.step === 0) {
          cloth.bar = base + n.bar;
          cloth.clear(cloth.bar);
          if (n.pattern !== live) useLoom.setState(useLoom.getState().chain ? { live: n.pattern, view: n.pattern, step: null } : { live: n.pattern });
        }
        for (const t of [6, 8]) if (!song.mute[t]) cloth.trail(cloth.bar, n.step, t, n.woven.find((x) => x.track === t)?.degree ?? null);
        for (const x of n.woven) {
          cloth.figure(cloth.bar, n.step, x.track, { v: x.vel, n: x.degree, len: x.len, r: x.hits });
          glow[x.track] = 0.4 + x.vel * 0.2;
          if (x.track === 0) cloth.bump = 0.55 + x.vel * 0.15;
        }
        at = n.when;
        step = n.step;
        sound.step = step;
        sound.at = at;
        sound.beat = beat;
        const g = grid.clientWidth / STEPS;
        head.style.width = `${g}px`;
        head.style.transform = `translateX(${step * g}px)`;
        head.style.opacity = "1";
      }
      let to = idle();
      if (started && at) {
        const f = Math.min(1, Math.max(0, (now - at) / beat));
        cloth.head = (step + f) * PER_STEP;
        // a finished bar is taken up all at once
        to = cloth.bar * PICKS;
      }
      cloth.top = near(cloth.top, to, dt, started ? 9 : 5);
      cloth.bump = near(cloth.bump, 0, dt, 3.4);
      cloth.fresh = near(cloth.fresh, started ? 1 : 0, dt, 6);
      cloth.draw(frame, ms / 1000);

      const y = frame.base + ((cloth.bar + 0.5) * PICKS - cloth.top) * frame.pick;
      const x = frame.x0 + cloth.head * frame.warp;
      const wide = STEPS * PER_STEP * frame.warp;
      const list = shuttles.current!.children as HTMLCollectionOf<HTMLElement>;
      for (let i = 0; i < list.length; i++) {
        const sx = started ? x + (i - 1) * wide : frame.x0 + (i - 1) * wide + wide * 0.5;
        const sy = started ? y : frame.edge - 30;
        list[i].style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
        list[i].style.visibility = sx < -200 || sx > w + 40 ? "hidden" : "visible";
      }
      for (let i = 0; i < 9; i++) {
        glow[i] = near(glow[i], 0, dt, 7);
        lamps[i]?.style.setProperty("--l", glow[i].toFixed(3));
      }
    };
    id = requestAnimationFrame(tick);
    const save = async () => {
      const blob = await cloth.picture(8, performance.now() / 1000);
      dispatchEvent(new CustomEvent("cloth-ready", { detail: blob }));
    };
    addEventListener("cloth-picture", save);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener("cloth-picture", save);
      off();
      watch.disconnect();
      cloth.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div ref={shuttles} aria-hidden>
        {[0, 1, 2].map((i) => (
          <Shuttle key={i} />
        ))}
      </div>
    </>
  );
}

/** Boat shuttle: wood pointed at both ends, with the bobbin showing through. */
function Shuttle() {
  return (
    <div className="shuttle">
      <svg viewBox="0 0 168 34" width="168" height="34">
        <defs>
          <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f2cf98" />
            <stop offset=".45" stopColor="#d29a58" />
            <stop offset="1" stopColor="#7d4a22" />
          </linearGradient>
          <linearGradient id="yarn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".5" />
            <stop offset=".5" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".5" />
          </linearGradient>
          <pattern id="turns" width="3" height="20" patternUnits="userSpaceOnUse" patternTransform="skewX(-9)">
            <rect width="1" height="20" fill="#000" opacity=".28" />
          </pattern>
        </defs>
        <path d="M0 17C22 4 44 1 62 1h44c18 0 40 3 62 16-22 13-44 16-62 16H62C44 33 22 30 0 17Z" fill="url(#wood)" />
        <path d="M8 16.5C28 7 46 4 62 4h44c16 0 34 3 54 12.5" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.2" />
        <path d="M22 14c18-4 26-5 36-5M26 21c14 3 22 4 34 4M112 10c12 0 24 2 34 5M110 25c14 0 22-2 32-4" fill="none" stroke="#6b3c18" strokeOpacity=".35" />
        <path d="M0 17c6-4 11-6 16-8v16c-5-2-10-4-16-8ZM168 17c-6-4-11-6-16-8v16c5-2 10-4 16-8Z" fill="#8f949b" />
        <rect x="46" y="7" width="76" height="20" rx="9" fill="#2a1409" />
        <rect x="52" y="9.5" width="64" height="15" rx="5" fill="var(--accent)" />
        <rect x="52" y="9.5" width="64" height="15" rx="5" fill="url(#turns)" />
        <rect x="52" y="9.5" width="64" height="15" rx="5" fill="url(#yarn)" />
      </svg>
    </div>
  );
}
