"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { darkroom } from "@/lib/darkroom";
import { Engine, type Frame, type View } from "@/lib/engine/engine";
import { apply, cropped, invert, printToPhoto, turned, type Size } from "@/lib/geometry";
import { useT } from "@/lib/i18n";
import { NEUTRAL, RING, clampRing, format } from "@/lib/params";
import { load, remember, useLab } from "@/lib/store";
import type { Edit } from "@/lib/types";
import { CropFrame } from "./crop";
import { useSize } from "./dial";

const PAPER = 12;
export const STRIPS = 7;
export const stripValues = (id: keyof typeof RING, now: number) => {
  const r = RING[id];
  const half = (STRIPS - 1) / 2;
  const mid = Math.max(r.min + r.spread * half, Math.min(r.max - r.spread * half, now));
  const start = r.max - r.min < r.spread * (STRIPS - 1) ? r.min : mid - r.spread * half;
  return Array.from({ length: STRIPS }, (_, i) => clampRing(r, start + i * r.spread));
};

/** View that shows the whole print, or the whole photo while cropping. */
export function fitView(photo: Size, edit: Edit, stage: Size, cropping: boolean): View {
  if (!cropping) {
    const c = cropped(photo, edit.crop);
    return { scale: Math.min((stage.w - PAPER * 2 - 4) / c.w, (stage.h - PAPER * 2 - 10) / c.h), x: 0, y: 0 };
  }
  const t = turned(photo, edit.crop.turns);
  const a = Math.abs((edit.crop.angle * Math.PI) / 180);
  const w = t.w * Math.cos(a) + t.h * Math.sin(a);
  const h = t.w * Math.sin(a) + t.h * Math.cos(a);
  const [x, y] = apply(invert(printToPhoto(photo, edit.crop)), 0.5, 0.5);
  return { scale: Math.min((stage.w - 40) / w, (stage.h - 40) / h), x, y };
}

export function Stage() {
  const t = useT();
  const [box, stage] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const wake = useRef<() => void>(() => {});
  const [size, setSize] = useState<Size | null>(null);
  const reveal = useRef(1);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [painting, setPainting] = useState(false);
  const lab = useLab();
  const { edit, id, tool, view: free, split, strip, zone, warn, brush, busy } = lab;

  const cropping = tool === "crop";
  const view = useMemo(() => (size && stage.w ? (cropping || !free ? fitView(size, edit, stage, cropping) : free) : null), [size, stage, cropping, free, edit]);
  // while a crop is being edited the picture must not change its scale under the handles
  const frame = useRef<Frame | null>(null);
  useEffect(() => {
    frame.current = view && {
      edit,
      view,
      stage,
      dpr: Math.min(2, window.devicePixelRatio || 1),
      cropping,
      split: split === null ? -1 : split * stage.w,
      zone: zone ?? -1,
      warn,
      mask: tool === "burn" && painting,
      strip: strip ? { ring: strip, values: stripValues(strip, edit.rings[strip]) } : null,
    };
    wake.current();
  }, [edit, view, stage, cropping, split, zone, warn, tool, painting, strip]);

  // engine and its loop
  useEffect(() => {
    let raf = 0;
    let measured: Edit | null = null;
    let filmsOf: Edit | null = null;
    let filmsAt = 0;
    let revealAt = 0;
    const el = canvas.current!;
    let e: Engine;
    try {
      e = new Engine(el);
    } catch {
      useLab.setState({ problem: "webgl", busy: null });
      return;
    }
    engine.current = darkroom.engine = e;
    const small = document.createElement("canvas");
    const tick = (now: number) => {
      raf = 0;
      let again = e.collect();
      const f = frame.current;
      if (f && useLab.getState().busy === null) {
        if (reveal.current < 1) {
          if (!revealAt) revealAt = now;
          reveal.current = Math.min(1, (now - revealAt) / 1900);
          again = true;
        } else revealAt = 0;
        if (measured !== f.edit) {
          measured = f.edit;
          const of = useLab.getState().id;
          e.measure(f.edit, (d, w, h) => {
            useLab.setState({ histogram: count(d) });
            if (useLab.getState().id !== of) return;
            remember(of, useLab.getState().edit, () => {
              small.width = w;
              small.height = h;
              small.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0);
              return new Promise((r) => small.toBlob(r, "image/jpeg", 0.82));
            });
          });
          again = true;
        }
        e.render({ ...f, reveal: reveal.current });
        if (filmsOf !== f.edit && now - filmsAt > 140 && darkroom.films) {
          filmsOf = f.edit;
          filmsAt = now;
          e.tryFilms(f.edit, darkroom.films);
          again = true;
        } else if (filmsOf !== f.edit) again = true;
      }
      if (again) raf ||= requestAnimationFrame(tick);
    };
    wake.current = () => {
      raf ||= requestAnimationFrame(tick);
    };
    const lost = (ev: Event) => {
      ev.preventDefault();
      location.reload();
    };
    el.addEventListener("webglcontextlost", lost);
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      cancelAnimationFrame(raf);
      wake.current = () => {};
      engine.current = darkroom.engine = null;
    };
  }, []);

  // photo
  useEffect(() => {
    let live = true;
    const photo = useLab.getState().photos.find((p) => p.id === id);
    const e = engine.current;
    if (!photo || !e) return;
    useLab.setState({ busy: photo.raw ? "raw" : "loading" });
    (async () => {
      try {
        const d = await load(photo, Math.min(8192, e.maxSize));
        if (!live) return;
        e.load(d.source, d.air);
        if ("image" in d.source) d.source.image.close();
        reveal.current = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0;
        setSize({ w: d.width, h: d.height });
        // a new object so the small print is measured again for this photo
        useLab.setState((s) => ({ busy: null, tones: d.tones, opened: s.opened + 1, edit: { ...(s.edits[id] ?? NEUTRAL) } }));
        wake.current();
      } catch {
        if (live) useLab.setState({ busy: null, problem: "format" });
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);

  const toPhoto = useCallback(
    (x: number, y: number) => {
      if (!view || !size) return [0, 0] as [number, number];
      return apply(printToPhoto(size, edit.crop), (x - stage.w / 2) / view.scale + view.x, (y - stage.h / 2) / view.scale + view.y);
    },
    [view, size, edit.crop, stage],
  );

  // zoom with the wheel or two fingers, around the pointer
  const zoomTo = useCallback(
    (scale: number, x: number, y: number) => {
      const s = useLab.getState();
      if (!size || s.tool === "crop") return;
      const fit = fitView(size, s.edit, stage, false);
      const now = s.view ?? fit;
      const next = Math.max(fit.scale, Math.min(8, scale));
      if (next <= fit.scale * 1.001) return useLab.setState({ view: null });
      const px = (x - stage.w / 2) / now.scale + now.x;
      const py = (y - stage.h / 2) / now.scale + now.y;
      useLab.setState({ view: hold(size, s.edit, stage, { scale: next, x: px - (x - stage.w / 2) / next, y: py - (y - stage.h / 2) / next }) });
    },
    [size, stage],
  );
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = useLab.getState();
      if (s.tool === "burn" && !e.ctrlKey && e.altKey) return;
      const r = el.getBoundingClientRect();
      const now = s.view?.scale ?? (size ? fitView(size, s.edit, stage, false).scale : 1);
      zoomTo(now * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [box, size, stage, zoomTo]);

  const touches = useRef(new Map<number, { x: number; y: number }>());
  const act = useRef<{ kind: "pan" | "paint" | "split" | "pinch"; x: number; y: number; view: View; span: number; moved: boolean; last: [number, number] } | null>(null);
  const local = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const long = size ? Math.max(size.w, size.h) : 1;
  const stampTo = (from: [number, number] | null, to: [number, number]) => {
    if (!size) return [];
    const kx = size.w / long;
    const ky = size.h / long;
    if (!from) return [to[0], to[1]];
    const d = Math.hypot((to[0] - from[0]) * kx, (to[1] - from[1]) * ky);
    const step = brush.radius * 0.18;
    const n = Math.floor(d / step);
    const out: number[] = [];
    for (let i = 1; i <= n; i++) out.push(from[0] + ((to[0] - from[0]) * i * step) / d, from[1] + ((to[1] - from[1]) * i * step) / d);
    return out;
  };

  const span = view && size ? { w: cropped(size, edit.crop).w * view.scale, h: cropped(size, edit.crop).h * view.scale, x: stage.w / 2 - view.x * view.scale, y: stage.h / 2 - view.y * view.scale } : null;
  const values = strip ? stripValues(strip, edit.rings[strip]) : null;
  const left = span ? Math.max(0, span.x - span.w / 2) : 0;
  const right = span ? Math.min(stage.w, span.x + span.w / 2) : 0;

  const down = (e: React.PointerEvent) => {
    if (!view || cropping || e.button) return;
    const p = local(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, p);
    const base = { ...p, view, span: 0, moved: false, last: [0, 0] as [number, number] };
    if (touches.current.size === 2) {
      const [a, b] = [...touches.current.values()];
      act.current = { ...base, kind: "pinch", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) };
      setPainting(false);
      return;
    }
    if (split !== null && Math.abs(p.x - split * stage.w) < 24) {
      act.current = { ...base, kind: "split" };
      return;
    }
    if (tool === "burn") {
      const at = toPhoto(p.x, p.y);
      act.current = { ...base, kind: "paint", last: at };
      setPainting(true);
      const stroke = { stops: brush.mode === "dodge" ? brush.stops : -brush.stops, radius: brush.radius, edges: brush.edges, points: [at[0], at[1]] };
      lab.change((d) => ({ ...d, strokes: [...d.strokes, stroke] }));
      return;
    }
    act.current = { ...base, kind: "pan" };
  };
  const move = (e: React.PointerEvent) => {
    const p = local(e);
    if (e.pointerType !== "touch") setPointer(p);
    const a = act.current;
    if (!a || !size) return;
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, p);
    if (a.kind === "pinch") {
      const [q, r] = [...touches.current.values()];
      if (!r) return;
      const s = Math.hypot(q.x - r.x, q.y - r.y);
      zoomTo((a.view.scale * s) / a.span, (q.x + r.x) / 2, (q.y + r.y) / 2);
      return;
    }
    if (!a.moved && Math.hypot(p.x - a.x, p.y - a.y) < 3) return;
    a.moved = true;
    if (a.kind === "split") return lab.set({ split: Math.max(0.02, Math.min(0.98, p.x / stage.w)) });
    if (a.kind === "paint") {
      const more = stampTo(a.last, toPhoto(p.x, p.y));
      if (!more.length) return;
      a.last = [more[more.length - 2], more[more.length - 1]];
      // grows the last stroke in place of the history: the whole gesture is one step
      useLab.setState((s) => {
        const strokes = s.edit.strokes.slice();
        const last = strokes[strokes.length - 1];
        strokes[strokes.length - 1] = { ...last, points: last.points.concat(more) };
        const next = { ...s.edit, strokes };
        return { edit: next, edits: { ...s.edits, [s.id]: next } };
      });
      return;
    }
    if (free) lab.set({ view: hold(size, edit, stage, { scale: a.view.scale, x: a.view.x - (p.x - a.x) / a.view.scale, y: a.view.y - (p.y - a.y) / a.view.scale }) });
  };
  const up = (e: React.PointerEvent) => {
    const a = act.current;
    touches.current.delete(e.pointerId);
    if (a?.kind === "pinch" && touches.current.size) return;
    act.current = null;
    setPainting(false);
    if (!a || a.moved || a.kind !== "pan") return;
    if (strip && values) {
      const i = Math.floor(((a.x - left) / (right - left)) * STRIPS);
      if (i >= 0 && i < STRIPS) lab.change((d) => ({ ...d, rings: { ...d.rings, [strip]: values[i] } }));
      lab.set({ strip: null });
    }
  };

  const reach = view ? brush.radius * long * view.scale : 0;
  const cursor = cropping ? "" : tool === "burn" ? "cursor-none" : strip ? "cursor-pointer" : free ? "cursor-grab active:cursor-grabbing" : "";
  return (
    <div ref={box} className={`relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden ${cursor}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setPointer(null)}
      onDoubleClick={(e) => {
        if (tool !== "none" || strip) return;
        const r = box.current!.getBoundingClientRect();
        if (free) lab.set({ view: null });
        else zoomTo(1 / Math.min(2, window.devicePixelRatio || 1), e.clientX - r.left, e.clientY - r.top);
      }}
    >
      {span && !cropping && !busy && (
        <div
          aria-hidden
          className="paper absolute"
          style={{ left: Math.round(span.x - span.w / 2) - PAPER, top: Math.round(span.y - span.h / 2) - PAPER, width: Math.round(span.w) + PAPER * 2, height: Math.round(span.h) + PAPER * 2 }}
        />
      )}
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" style={{ opacity: busy ? 0 : 1 }} aria-label={t("after")} role="img" />
      {busy && (
        <p role="status" className="absolute inset-0 flex items-center justify-center text-[15px] text-black">
          {t(busy === "raw" ? "rawLoading" : "loading")}
        </p>
      )}
      {cropping && size && view && !busy && <CropFrame photo={size} stage={stage} view={view} />}
      {split !== null && !cropping && (
        <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: split * stage.w }}>
          <div className="absolute inset-y-0 -left-px w-0.5 bg-white shadow-[0_0_0_.5px_rgba(0,0,0,.6)]" />
          <div className="absolute top-1/2 -left-[15px] flex h-[30px] w-[30px] -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_1px_4px_rgba(0,0,0,.5)]">
            <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor"><path d="M5 0v10L0 5zM11 0v10l5-5z" /></svg>
          </div>
          <span className="tag absolute bottom-6 right-3">{t("before")}</span>
          <span className="tag absolute bottom-6 left-3">{t("after")}</span>
        </div>
      )}
      {values && span && (
        <div className="pointer-events-none absolute inset-0">
          {values.map((v, i) => {
            const w = (right - left) / STRIPS;
            const now = v === edit.rings[strip!];
            return (
              <div key={i} className="absolute flex justify-center border-l border-white/70 first:border-l-0" style={{ left: left + w * i, width: w, top: Math.max(0, span.y - span.h / 2), height: Math.min(stage.h, span.h) }}>
                <span className={`tag mt-auto mb-2 h-fit ${now ? "!bg-white !text-black" : ""}`}>{format(RING[strip!], v, lab.lang)}</span>
              </div>
            );
          })}
        </div>
      )}
      {tool === "burn" && pointer && (
        <svg aria-hidden className="pointer-events-none absolute" style={{ left: pointer.x - reach - 2, top: pointer.y - reach - 2, width: reach * 2 + 4, height: reach * 2 + 4 }}>
          <circle cx="50%" cy="50%" r={reach} fill="none" stroke="black" strokeOpacity=".55" strokeWidth="3" />
          <circle cx="50%" cy="50%" r={reach} fill="none" stroke="white" strokeWidth="1.3" />
          <path d={`M${reach + 2} ${reach - 3}v10M${reach - 3} ${reach + 2}h10`} stroke="white" strokeWidth="1.3" style={{ display: brush.mode === "burn" ? undefined : "none" }} />
          <path d={`M${reach - 3} ${reach + 2}h10`} stroke="white" strokeWidth="1.3" />
        </svg>
      )}
    </div>
  );
}

/** Keeps the print inside the stage while panning. */
function hold(photo: Size, edit: Edit, stage: Size, v: View): View {
  const c = cropped(photo, edit.crop);
  const mx = Math.max(0, c.w / 2 - stage.w / 2 / v.scale + 40 / v.scale);
  const my = Math.max(0, c.h / 2 - stage.h / 2 / v.scale + 40 / v.scale);
  return { scale: v.scale, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) };
}

function count(d: Uint8ClampedArray) {
  const h = { r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256), l: new Uint32Array(256) };
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    h.r[d[i]]++;
    h.g[d[i + 1]]++;
    h.b[d[i + 2]]++;
    h.l[(d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8]++;
  }
  return h;
}
