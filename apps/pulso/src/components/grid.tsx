"use client";

import { useEffect, useRef } from "react";
import { DEGREES, SCALES, STEPS, TONAL, TRACKS } from "@/engine/song";
import { sound } from "@/lib/audio";
import { DYES } from "@/lib/dyes";
import { words } from "@/lib/i18n";
import { HEIGHTS, motif, PER_STEP } from "@/lib/motif";
import { choose, edit, setMute, setStep, useLoom, wipeStep, type State } from "@/lib/store";
import { rest } from "@/engine/song";

const LINE = "58, 128, 118";

/** Rows are even until a tune is chosen: that one opens so every note has its line. */
const rowsFor = (track: number, h: number) => {
  const open = track >= TONAL;
  const small = open ? h * 0.074 : h / 9;
  let y = 0;
  return TRACKS.map((_, i) => {
    const size = open && i === track ? h - small * 8 : small;
    const row = { y, h: size };
    y += size;
    return row;
  });
};

function paint(c: CanvasRenderingContext2D, w: number, h: number, s: State, rows: { y: number; h: number }[]) {
  const dye = DYES[s.song.dye];
  const step = w / STEPS;
  const unit = step / PER_STEP;
  c.clearRect(0, 0, w, h);
  const lines = (list: number[], alpha: number, wide: number, down: boolean) => {
    c.strokeStyle = `rgba(${LINE}, ${alpha})`;
    c.lineWidth = wide;
    c.beginPath();
    for (const p of list) {
      if (down) {
        c.moveTo(p, 0);
        c.lineTo(p, h);
      } else {
        c.moveTo(0, p);
        c.lineTo(w, p);
      }
    }
    c.stroke();
  };
  const span = (n: number, k: number) => Array.from({ length: n + 1 }, (_, i) => i * k);
  lines(span(STEPS * 4, step / 4), 0.2, 1, true);
  for (const r of rows) lines(span(Math.max(2, Math.round(r.h / (step / 4))), r.h / Math.max(2, Math.round(r.h / (step / 4)))).map((y) => r.y + y), 0.2, 1, false);
  lines(span(STEPS, step), 0.5, 1, true);
  lines([...rows.map((r) => r.y), h], 0.75, 1, false);
  lines(span(4, step * 4), 1, 2, true);

  const pattern = s.song.patterns[s.view];
  rows.forEach((r, t) => {
    const muted = s.song.mute[t];
    c.globalAlpha = muted ? 0.28 : 1;
    const open = t === s.track && t >= TONAL;
    if (open) {
      const lane = r.h / DEGREES;
      const tones = SCALES[s.song.scale].length;
      c.fillStyle = `rgba(${LINE}, .16)`;
      for (let d = 0; d < DEGREES; d += tones) c.fillRect(0, r.y + (DEGREES - 1 - d) * lane, w, lane);
    }
    pattern[t].forEach((x, k) => {
      if (!x.v) return;
      const x0 = k * step;
      const long = Math.min(t >= TONAL ? x.len : 1, STEPS - k) * step;
      if (open) {
        const lane = r.h / DEGREES;
        const y = r.y + (DEGREES - 1 - x.n) * lane;
        c.fillStyle = dye.weft;
        c.fillRect(x0 + 0.5, y, long - 1, lane);
        c.fillStyle = dye.threads[t];
        const part = step / x.r;
        const inset = 2.2;
        if (x.r === 1) c.fillRect(x0 + inset, y + inset, long - inset * 2, lane - inset * 2);
        else for (let i = 0; i < x.r; i++) c.fillRect(x0 + i * part + inset, y + inset, part - inset * 1.4, lane - inset * 2);
        c.fillStyle = x.v === 3 ? dye.accent : x.v === 1 ? dye.weft : dye.threads[t];
        if (x.v !== 2) c.fillRect(x0 + inset, y + inset, 5, lane - inset * 2);
      } else {
        const rise = r.h / HEIGHTS[t];
        c.fillStyle = dye.weft;
        c.fillRect(x0 + 0.5, r.y + 0.5, long - 1, r.h - 1);
        motif(t, x, (mx, my, col) => {
          if (x0 + mx * unit >= w || my < 0 || my >= HEIGHTS[t]) return;
          c.fillStyle = col === 10 ? dye.accent : dye.threads[col - 1];
          c.fillRect(x0 + mx * unit, r.y + my * rise, unit + 0.4, rise + 0.4);
        });
        // the lines of the paper show through the paint
        c.fillStyle = "rgba(0, 0, 0, .13)";
        for (let i = 1; i < (long / step) * 4; i++) c.fillRect(x0 + (i * step) / 4, r.y, 1, r.h);
      }
      if (x.p) {
        // washed out: it only sounds sometimes
        c.fillStyle = `rgba(222, 232, 224, ${0.22 + x.p * 0.17})`;
        c.fillRect(x0 + 0.5, r.y + 0.5, long - 1, r.h - 1);
      }
      if (t === s.track && k === s.step) {
        c.strokeStyle = "#17151c";
        c.lineWidth = 2;
        if (open) c.strokeRect(x0 + 1, r.y + (DEGREES - 1 - x.n) * (r.h / DEGREES), long - 2, r.h / DEGREES);
        else c.strokeRect(x0 + 1, r.y + 1, long - 2, r.h - 2);
      }
    });
    c.globalAlpha = 1;
  });
}

type Drag = { track: number; step: number; degree: number; on: boolean; from: number; kept: boolean; moved: boolean; key: string };

export function Grid() {
  const { lang, song, view, track, step } = useLoom();
  const w = words[lang];
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLOListElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const el = box.current!;
    const cv = canvas.current!;
    const c = cv.getContext("2d")!;
    let rows = rowsFor(useLoom.getState().track, el.clientHeight);
    let id = 0;
    const place = () => {
      const list = [...names.current!.children, ...el.querySelectorAll("[data-row]")] as HTMLElement[];
      list.forEach((n, i) => {
        const r = rows[i % 9];
        n.style.top = `${r.y}px`;
        n.style.height = `${r.h}px`;
      });
    };
    const draw = () => {
      const d = Math.min(2, devicePixelRatio);
      const [ww, hh] = [el.clientWidth, el.clientHeight];
      if (cv.width !== Math.round(ww * d) || cv.height !== Math.round(hh * d)) {
        cv.width = Math.round(ww * d);
        cv.height = Math.round(hh * d);
      }
      c.setTransform(d, 0, 0, d, 0, 0);
      paint(c, ww, hh, useLoom.getState(), rows);
    };
    const settle = () => {
      cancelAnimationFrame(id);
      const want = rowsFor(useLoom.getState().track, el.clientHeight);
      const step = () => {
        let still = true;
        rows = rows.map((r, i) => {
          const y = r.y + (want[i].y - r.y) * 0.28;
          const h = r.h + (want[i].h - r.h) * 0.28;
          if (Math.abs(want[i].y - y) + Math.abs(want[i].h - h) > 0.4) still = false;
          return still ? want[i] : { y, h };
        });
        if (still) rows = want;
        place();
        draw();
        if (!still) id = requestAnimationFrame(step);
      };
      step();
    };
    place();
    draw();
    let was = useLoom.getState();
    const off = useLoom.subscribe((s) => {
      if (s.track !== was.track) settle();
      else if (s.song !== was.song || s.view !== was.view || s.step !== was.step) draw();
      was = s;
    });
    const watch = new ResizeObserver(() => {
      rows = rowsFor(useLoom.getState().track, el.clientHeight);
      place();
      draw();
    });
    watch.observe(el);
    return () => {
      off();
      watch.disconnect();
      cancelAnimationFrame(id);
    };
  }, []);

  const spot = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const rows = rowsFor(track, r.height);
    const y = e.clientY - r.top;
    const t = drag.current?.track ?? Math.max(0, rows.findLastIndex((q) => y >= q.y));
    const k = Math.max(0, Math.min(STEPS - 1, Math.floor(((e.clientX - r.left) / r.width) * STEPS)));
    const d = Math.max(0, Math.min(DEGREES - 1, DEGREES - 1 - Math.floor(((y - rows[t].y) / rows[t].h) * DEGREES)));
    return { t, k, d };
  };

  const down = (e: React.PointerEvent) => {
    if (e.button) return;
    const { t, k, d } = spot(e);
    const cells = song.patterns[view][t];
    if (t >= TONAL && t !== track) return choose(t);
    e.currentTarget.setPointerCapture(e.pointerId);
    const key = `d${performance.now()}`;
    choose(t);
    if (t < TONAL) {
      const on = !cells[k].v;
      drag.current = { track: t, step: k, degree: 0, on, from: k, kept: false, moved: false, key };
      if (on) setStep(t, k, { ...rest(), v: k % 4 ? 2 : 3 }, key);
      else wipeStep(t, k, key);
      useLoom.setState({ step: on ? k : null });
      if (on && !useLoom.getState().playing) void sound.touch(t, 0);
      return;
    }
    // a note already there is taken by its body
    let from = k;
    while (from >= 0 && !(cells[from].v && from + cells[from].len > k)) from--;
    const kept = from >= 0;
    if (!kept) {
      from = k;
      setStep(t, k, { ...rest(), v: 2, n: d }, key);
    } else if (cells[from].n !== d) setStep(t, from, { n: d }, key);
    drag.current = { track: t, step: k, degree: d, on: true, from, kept: kept && cells[from].n === d, moved: false, key };
    useLoom.setState({ step: from });
    if (!useLoom.getState().playing) void sound.touch(t, d);
  };

  const move = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const { k, d } = spot(e);
    if (g.track < TONAL) {
      if (k === g.step) return;
      for (let i = Math.min(k, g.step); i <= Math.max(k, g.step); i++) {
        const cell = useLoom.getState().song.patterns[view][g.track][i];
        if (g.on && !cell.v) setStep(g.track, i, { ...rest(), v: i % 4 ? 2 : 3 }, g.key);
        if (!g.on && cell.v) wipeStep(g.track, i, g.key);
      }
      g.step = k;
      return;
    }
    if (k === g.step && d === g.degree) return;
    g.moved = true;
    if (d !== g.degree && !useLoom.getState().playing) void sound.touch(g.track, d);
    g.step = k;
    g.degree = d;
    const len = Math.max(1, k - g.from + 1);
    edit((s) => {
      const cells = s.patterns[view][g.track];
      Object.assign(cells[g.from], { n: d, len });
      for (let i = g.from + 1; i < g.from + len; i++) cells[i] = rest();
    }, g.key);
  };

  const up = () => {
    const g = drag.current;
    drag.current = null;
    if (g && g.track >= TONAL && g.kept && !g.moved) {
      wipeStep(g.track, g.from, g.key);
      useLoom.setState({ step: null });
    }
  };

  const key = (e: React.KeyboardEvent, t: number, k: number) => {
    const cell = song.patterns[view][t][k];
    const go = (a: number, b: number) => box.current!.querySelector<HTMLButtonElement>(`[data-cell="${(a + 9) % 9}-${(b + STEPS) % STEPS}"]`)?.focus();
    const dir = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (dir) {
      e.preventDefault();
      if (e.altKey && dir[0] && t >= TONAL && cell.v) return setStep(t, k, { n: Math.max(0, Math.min(DEGREES - 1, cell.n - dir[0])) });
      choose((t + dir[0] + 9) % 9);
      go(t + dir[0], k + dir[1]);
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(t);
      if (cell.v) wipeStep(t, k);
      else setStep(t, k, { ...rest(), v: 2, n: 0 });
      useLoom.setState({ step: cell.v ? null : k });
    }
  };

  return (
    <div className="sheet">
      <ol ref={names} className="names">
        {TRACKS.map((id, t) => (
          <li key={id} data-on={t === track} data-muted={song.mute[t]}>
            <button type="button" data-lamp={t} className="swatch" style={{ "--c": `var(--t${t})` } as React.CSSProperties} aria-label={`${w.mute}: ${w.tracks[t]}`} aria-pressed={song.mute[t]} onClick={() => setMute(t)} />
            <button type="button" className="name" onClick={() => choose(t)}>
              {w.tracks[t]}
            </button>
          </li>
        ))}
      </ol>
      <div id="grid" ref={box} className="grid-box" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} className="absolute inset-0 size-full" />
        <div id="head" />
        {TRACKS.map((id, t) => (
          <div key={id} data-row={t} role="group" aria-label={w.tracks[t]}>
            {song.patterns[view][t].map((x, k) => (
              <button key={k} type="button" data-cell={`${t}-${k}`} tabIndex={t === track && k === (step ?? 0) ? 0 : -1} aria-pressed={x.v > 0} aria-label={`${w.tracks[t]}, ${w.step} ${k + 1}, ${x.v ? w.on : w.off}`} onKeyDown={(e) => key(e, t, k)} />
            ))}
          </div>
        ))}
      </div>
      <div className="counts" aria-hidden>
        {[1, 5, 9, 13].map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
    </div>
  );
}
