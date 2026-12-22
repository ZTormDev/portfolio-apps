"use client";

import { useEffect, useRef } from "react";
import type { Words } from "@/lib/i18n";
import type { Shape, Tip } from "@/lib/model";
import { painted } from "@/lib/paint";
import { edit, grab, release, setLight, setStyle, setWord, useSign } from "@/lib/store";
import { Icon, TipArt } from "./icons";

const SHAPES: Shape["type"][] = ["flower", "band", "rect", "oval", "star"];
export const TIPS: Tip[] = ["filete", "gota", "latigo", "parejo"];

/** The black plate over the sheet: what the tool does and its options. */
export function Strip({ w }: { w: Words }) {
  const tool = useSign((s) => s.tool), shape = useSign((s) => s.shape), mine = useSign((s) => s.mine), replay = useSign((s) => s.replay), note = useSign((s) => s.note), tip = useSign((s) => s.style.tip);
  if (note) return <div className="strip" role="status">{note}</div>;
  if (replay) return null;
  if (tool === "pick" && mine) return null;
  return (
    <div className="strip" data-ui>
      {tool === "shape" && SHAPES.map((t) => (
        <button key={t} type="button" aria-pressed={shape === t} onClick={() => useSign.setState({ shape: t })}><Icon name={t} size={20} />{w.shapes[t]}</button>
      ))}
      {tool === "brush" && TIPS.map((t) => <button key={t} type="button" aria-pressed={tip === t} title={w.tips[t]} aria-label={w.tips[t]} onClick={() => setStyle({ tip: t })}><TipArt tip={t} /></button>)}
      <span>{w.hints[tool]}</span>
    </div>
  );
}

/** The sun: every highlight and shadow on the sign follows it. */
export function Dial({ w }: { w: Words }) {
  const light = useSign((s) => s.doc.light), ref = useRef<HTMLDivElement>(null);
  const turn = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
    if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
    setLight(a);
  };
  const deg = Math.round((((light * 180) / Math.PI) % 360 + 360) % 360);
  return (
    <div
      ref={ref} className="dial" data-ui data-keys role="slider" tabIndex={0} aria-label={w.lightDial} title={w.lightDial} aria-valuemin={0} aria-valuemax={359} aria-valuenow={deg}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab(); turn(e); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) turn(e); }}
      onPointerUp={(e) => { release(); e.currentTarget.blur(); }} onPointerCancel={release}
      onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); setLight(light + d * 0.12); } }}
    >
      <svg viewBox="-50 -50 100 100" aria-hidden>
        <circle r="46" className="ring" />
        <g transform={`rotate(${(light * 180) / Math.PI})`}>
          <path d="M-20 -13L-44 -17L-44 17L-20 13Z" className="shade" />
          {[-60, -30, 0, 30, 60].map((a) => <path key={a} d="M14.500 -1.600L23 0L14.500 1.600Z" transform={`translate(33 0) rotate(${a + 180}) scale(.95)`} className="ray" />)}
          <circle cx="33" r="10" className="sun" />
        </g>
        <circle r="17" className="ball" />
        <circle r="5" cx={Math.cos(light) * 8} cy={Math.sin(light) * 8} className="glint" />
      </svg>
    </div>
  );
}

/** Box to type the letters, right under the word on the sheet. */
export function Writer({ w }: { w: Words }) {
  const id = useSign((s) => s.editing), item = useSign((s) => s.doc.items.find((i) => i.id === s.editing)), view = useSign((s) => s.view), size = useSign((s) => s.size), light = useSign((s) => s.doc.light), ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (id) { ref.current?.focus(); ref.current?.select(); } }, [id]);
  if (!id || item?.kind !== "word") return null;
  const b = painted(item, light).own, seen = Number.isFinite(b.x0), x = seen ? (b.x0 + b.x1) / 2 : item.m[4], y = seen ? b.y1 : item.m[5];
  const left = Math.max(130, Math.min(size.w - 130, (x - view.x) * view.z)), top = Math.max(20, Math.min(size.h - 90, (y - view.y) * view.z + 22));
  const done = () => { useSign.setState({ editing: null }); if (!item.word.text.trim()) edit((i) => (i.id === id ? { ...i, word: { ...item.word, text: "?" } } as typeof i : i)); };
  return (
    <textarea ref={ref} className="writer" data-ui aria-label={w.text} rows={item.word.text.split("\n").length} style={{ left, top }} value={item.word.text} onChange={(e) => setWord({ text: e.target.value })} onBlur={done}
      onKeyDown={(e) => { if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}
