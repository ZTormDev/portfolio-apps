"use client";

import { useState } from "react";
import { TINS, tone } from "@/lib/color";
import { combine, type Cut } from "@/lib/convert";
import type { Words } from "@/lib/i18n";
import { type Item, type Shape, type Style, type Vine, type Word } from "@/lib/model";
import { align, type EchoMode, flip, grab, group, order, release, remove, setEcho, setShape, setStyle, setVine, setWord, type Side, spread, twin, ungroup, useSign } from "@/lib/store";
import { setTool } from "@/lib/tools";
import { FONTS } from "@/lib/word";
import { type Art, Icon, TipArt } from "./icons";
import { TIPS } from "./strip";

function Slider({ label, value, min, max, step = 0.01, show, onChange }: { label: string; value: number; min: number; max: number; step?: number; show?: (v: number) => string; onChange: (v: number) => void }) {
  const q = Math.max(0, Math.min(1, (value - min) / (max - min))), text = show ? show(value) : `${Math.round(q * 100)}`;
  return (
    <label className="slider">
      <span>{label}</span>
      <i style={{ "--q": q } as React.CSSProperties}><input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onPointerDown={grab} onPointerUp={release} onPointerCancel={release} onChange={(e) => onChange(+e.target.value)} /></i>
      <output>{text}</output>
    </label>
  );
}
type Slot = "fill" | "fill2" | "line" | "cast";

function Tins({ w, style, kind }: { w: Words; style: Style; kind: Item["kind"] | "flower" | "band" | null }) {
  const es = useSign((s) => s.es), [slot, setSlot] = useState<Slot>("fill"), now = style[slot];
  const names: Record<Slot, string> = { ...w.slots, ...(kind === "vine" ? { line: w.bead } : kind === "flower" ? { fill2: w.rim, line: w.heart } : kind === "band" ? { line: w.stripe } : {}) };
  const put = (c: string | null) => setStyle({ [slot]: c ?? (slot === "cast" ? "#000000" : null) });
  return (
    <>
      <div className="slots">
        {(["fill", "fill2", "line", "cast"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={slot === s} onClick={() => setSlot(s)}><i data-none={style[s] === null || undefined} style={{ background: style[s] ?? undefined }} />{names[s]}</button>
        ))}
      </div>
      <div className="tins">
        {TINS.map(([c, a, b]) => <button key={c} type="button" aria-pressed={now === c} title={es ? a : b} aria-label={es ? a : b} style={{ "--c": c, "--d": tone(c, -0.35) } as React.CSSProperties} onClick={() => put(c)} />)}
      </div>
      <div className="mix">
        <label><input type="color" value={now ?? "#ffffff"} onPointerDown={grab} onChange={(e) => put(e.target.value)} onBlur={release} />{w.mixIt}</label>
        <button type="button" disabled={now === null || slot === "cast"} onClick={() => put(null)}>{w.none}</button>
      </div>
    </>
  );
}

export function Paint({ w }: { w: Words }) {
  const one = useSign((s) => (s.picked.length ? s.doc.items.find((i) => i.id === s.picked[s.picked.length - 1]) : undefined)), many = useSign((s) => s.picked.length), tool = useSign((s) => s.tool);
  const next = useSign((s) => s.style), nextVine = useSign((s) => s.vine), nextWord = useSign((s) => s.word), echo = useSign((s) => s.echo), shapeType = useSign((s) => s.shape);
  const style = one?.style ?? next, kind = one ? one.kind : tool === "vine" ? "vine" : tool === "word" ? "word" : tool === "shape" ? "shape" : null;
  const vine = one?.kind === "vine" ? one.vine : nextVine, word = one?.kind === "word" ? one.word : nextWord, shape = one?.kind === "shape" ? one.shape : null;
  const special = shape ? shape.type : !one && kind === "shape" ? shapeType : null, solid = kind === "word" || kind === "shape" || (one?.kind === "path" && one.subs.some((s) => s.closed));
  const pc = (v: number) => `${Math.round(v * 100)}`, px = (v: number) => (v < 10 ? v.toFixed(1) : `${Math.round(v)}`), mode: EchoMode = one ? (!one.echo ? "none" : one.echo.n > 1 ? "turn" : "mirror") : echo.mode;
  const vines: [keyof Omit<Vine, "both" | "seed">, number, number][] = [["size", 6, 70], ["leaves", 0, 1], ["leaf", 0.4, 1.7], ["curl", 0.15, 1.5], ["branch", 0, 1], ["beads", 0, 1]];
  const words: [keyof Omit<Word, "text" | "font">, number, number][] = [["size", 16, 500], ["arc", -1, 1], ["swell", -1, 1], ["space", -0.12, 0.4]];
  return (
    <section className="paint" aria-label={w.paint}>
      <h2>{w.paint}</h2>
      <Tins w={w} style={style} kind={special === "flower" || special === "band" ? special : kind} />
      {(!solid || style.line) && special !== "flower" && special !== "band" && kind !== "vine" && <Slider label={w.width} value={style.width} min={1} max={solid ? 30 : 90} step={0.5} show={px} onChange={(v) => setStyle({ width: v })} />}
      {kind === "vine" && vines.map(([k, a, b]) => <Slider key={k} label={w.vine[k]} value={vine[k]} min={a} max={b} step={k === "size" ? 0.5 : 0.01} show={k === "size" ? px : pc} onChange={(v) => setVine({ [k]: v })} />)}
      {kind === "word" && (
        <>
          <div className="fonts">{FONTS.map(([f, n]) => <button key={f} type="button" aria-pressed={word.font === f} title={n} style={{ fontFamily: `"t-${f}"` }} aria-label={n} onClick={() => setWord({ font: f })}>Aa</button>)}</div>
          {words.map(([k, a, b]) => <Slider key={k} label={w.word[k]} value={word[k]} min={a} max={b} step={k === "size" ? 1 : 0.01} show={k === "size" ? px : pc} onChange={(v) => setWord({ [k]: v })} />)}
        </>
      )}
      {shape && <ShapeBox w={w} shape={shape} />}
      <Slider label={w.light} value={style.light} min={0} max={1} show={pc} onChange={(v) => setStyle({ light: v })} />
      <Slider label={w.shade} value={style.shade} min={0} max={1} show={pc} onChange={(v) => setStyle({ shade: v })} />
      <Slider label={w.depth} value={style.depth} min={0} max={60} step={0.5} show={px} onChange={(v) => setStyle({ depth: v })} />
      {!solid && kind !== "vine" && <div className="tips" role="group" aria-label={w.tip}>{TIPS.map((t) => <button key={t} type="button" aria-pressed={style.tip === t} title={w.tips[t]} aria-label={w.tips[t]} onClick={() => setStyle({ tip: t })}><TipArt tip={t} /></button>)}</div>}
      {kind === "vine" && <div className="pair"><button type="button" aria-pressed={vine.both} onClick={() => setVine({ both: !vine.both })}>{w.both}</button><button type="button" onClick={() => setVine({ seed: vine.seed + 1 })}>{w.other}</button></div>}

      <h2>{w.repeat}</h2>
      <div className="three" role="group" aria-label={w.repeat}>{(["none", "mirror", "turn"] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setEcho({ mode: m })}>{w.modes[m]}</button>)}</div>
      {mode === "turn" && <Slider label={w.turns} value={one?.echo?.n ?? echo.n} min={2} max={24} step={1} show={String} onChange={(n) => setEcho({ n, mode: "turn" })} />}

      {many > 0 && (
        <>
          <h2>{w.arrange}</h2>
          <div className="acts-grid">
            {(["left", "center", "right", "top", "middle", "bottom"] as Side[]).map((s, i) => <Act key={s} art={i % 3 === 1 ? "center" : "left"} turn={[0, 0, 180, 90, 90, 270][i]} label={w.align[s]} go={() => align(s)} />)}
            <Act art="flip" label={w.flipX} go={() => flip("x")} />
            <Act art="flip" turn={90} label={w.flipY} go={() => flip("y")} />
            <Act art="up" label={w.front} go={() => order(1)} />
            <Act art="up" turn={180} label={w.back} go={() => order(-1)} />
            <Act art="twin" label={`${w.twin} (Ctrl+D)`} go={() => twin(20)} />
            <Act art="nodes" label={w.points} go={() => setTool("nodes")} off={many !== 1} />
            <Act art="group" label={one?.group ? w.ungroup : `${w.group} (Ctrl+G)`} go={() => (one?.group ? ungroup() : group())} off={!one?.group && many < 2} />
            <Act art="spread" label={w.spreadX} go={() => spread("x")} off={many < 3} />
            <Act art="spread" turn={90} label={w.spreadY} go={() => spread("y")} off={many < 3} />
            {(["unite", "subtract", "intersect", "exclude"] as Cut[]).map((c) => <Act key={c} art={c} label={w.cuts[c]} go={() => void combine(c)} off={many < 2} />)}
            <Act art="bin" label={w.remove} go={remove} />
          </div>
        </>
      )}
    </section>
  );
}
const Act = ({ art, turn, label, go, off }: { art: Art; turn?: number; label: string; go: () => void; off?: boolean }) => <button type="button" title={label} aria-label={label} disabled={off} onClick={go}><Icon name={art} size={19} turn={turn} /></button>;

function ShapeBox({ w, shape }: { w: Words; shape: Shape }) {
  const s = shape, n = (v: number) => `${Math.round(v)}`, pc = (v: number) => `${Math.round(v * 100)}`, go = (k: string) => (v: number) => setShape({ [k]: v });
  if (s.type === "rect") return (
    <>
      <Slider label={w.shape.r} value={Math.min(s.r, Math.min(s.w, s.h) / 2)} min={0} max={Math.min(s.w, s.h) / 2} step={0.5} show={n} onChange={go("r")} />
      <div className="three">{(["scoop", "round", "cut"] as const).map((c) => <button key={c} type="button" aria-pressed={s.corner === c} onClick={() => setShape({ corner: c })}>{w.corners[c]}</button>)}</div>
    </>
  );
  if (s.type === "star") return (
    <>
      <Slider label={w.shape.points} value={s.points} min={3} max={32} step={1} show={n} onChange={go("points")} />
      <Slider label={w.shape.deep} value={s.deep} min={0.02} max={0.9} show={pc} onChange={go("deep")} />
      <Slider label={w.shape.soft} value={s.soft} min={0} max={1} show={pc} onChange={go("soft")} />
    </>
  );
  if (s.type === "flower") return (
    <>
      <Slider label={w.shape.petals} value={s.petals} min={4} max={14} step={1} show={n} onChange={go("petals")} />
      <Slider label={w.shape.rows} value={s.rows} min={1} max={5} step={1} show={n} onChange={go("rows")} />
      <div className="pair"><button type="button" onClick={() => setShape({ seed: s.seed + 1 })}>{w.other}</button></div>
    </>
  );
  if (s.type === "band") return (
    <>
      <Slider label={w.shape.arc} value={s.arc} min={-0.8} max={0.8} show={pc} onChange={go("arc")} />
      <Slider label={w.shape.tails} value={s.tails} min={0} max={3} show={pc} onChange={go("tails")} />
    </>
  );
  return null;
}
