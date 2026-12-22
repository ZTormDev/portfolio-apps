"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Words } from "@/lib/i18n";
import { baseStyle, baseWord, type Item } from "@/lib/model";
import { png, saveFile } from "@/lib/export";
import { toSvg } from "@/lib/paint";
import { sampleDoc, SAMPLES } from "@/lib/samples";
import { deleteDoc, newDoc, openDoc, pickedItems, redo, rename, say, undo, useSign } from "@/lib/store";
import { onFont } from "@/lib/word";
import { Plate } from "./bumper";
import { Icon } from "./icons";
import { Thumb } from "./thumb";

/** Closes when you touch anywhere else. */
function Drop({ label, icon, className = "", children }: { label: React.ReactNode; icon?: React.ReactNode; className?: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className={`drop ${className}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}{label}</button>
      {open && <div className="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

/** The name of the app, painted with its own engine and lit by the same sun. */
function Logo() {
  const light = useSign((s) => s.doc.light), [ready, setReady] = useState(0);
  useEffect(() => onFont(() => setReady((n) => n + 1)), []);
  const svg = useMemo(() => {
    const item: Item = { id: "logo", name: "Trazo", rot: 0, echo: null, kind: "word", m: [1, 0, 0, 1, 0, 0], word: { ...baseWord, text: "Trazo", font: "caprasimo", size: 100 }, style: { ...baseStyle, fill: "#e8202f", fill2: "#d3122a", line: "#ffffff", width: 3, depth: 9, cast: "#17130c", light: 0.7, shade: 0.4 } };
    return ready ? toSvg([item], light, "Trazo") : "";
  }, [light, ready]);
  // eslint-disable-next-line @next/next/no-img-element -- an SVG made on the spot
  return <h1 className="logo" aria-label="Trazo">{svg ? <img alt="" src={`data:image/svg+xml,${encodeURIComponent(svg)}`} /> : "Trazo"}</h1>;
}

export function Top({ w }: { w: Words }) {
  const es = useSign((s) => s.es), doc = useSign((s) => s.doc), docs = useSign((s) => s.docs), past = useSign((s) => s.past.length), next = useSign((s) => s.next.length), replay = useSign((s) => s.replay), some = useSign((s) => s.picked.length > 0);
  const samples = useMemo(() => SAMPLES.map((s) => sampleDoc(s.id, es)), [es]);
  const [only, setOnly] = useState(false);
  const list = () => (only && some ? pickedItems() : doc.items), name = doc.name || "trazo";
  const save = async (scale: number) => { const b = await png(list(), doc.light, scale); if (b) { saveFile(b, `${name}.png`); say(w.saved); } else say(w.failed); };
  return (
    <header className="top">
      <Logo />
      <Drop className="sign" label={<><span>{doc.name}</span><Icon name="down" size={11} /></>}>
        {(close) => (
          <div className="signs">
            <label>{w.name}<input value={doc.name} maxLength={40} onChange={(e) => rename(e.target.value)} /></label>
            <h3>{w.samples}</h3>
            <div className="shots">
              {samples.map((d) => (
                <button key={d.id} type="button" onClick={() => { openDoc(d, false); useSign.setState({ replay: performance.now() }); close(); }}><Thumb items={d.items} light={d.light} w={150} h={96} /><span>{d.name}</span></button>
              ))}
              <button type="button" className="fresh" onClick={() => { newDoc(); close(); }}><i><Icon name="plus" size={26} /></i><span>{w.fresh}</span></button>
            </div>
            {docs.length > 0 && <h3>{w.mine}</h3>}
            <div className="shots">
              {docs.map((d) => (
                <div key={d.id}>
                  <button type="button" onClick={() => { openDoc(d, true); close(); }}><Thumb items={d.items} light={d.light} w={150} h={96} /><span>{d.name}</span></button>
                  {d.id !== doc.id && <button type="button" className="bin" title={w.drop} aria-label={`${w.drop}: ${d.name}`} onClick={() => void deleteDoc(d.id)}><Icon name="bin" size={14} /></button>}
                </div>
              ))}
            </div>
            <div className="small-plate"><Plate w={w} /></div>
          </div>
        )}
      </Drop>
      <div className="acts">
        <button type="button" disabled={!past} onClick={undo} title={`${w.undo} (Ctrl+Z)`} aria-label={w.undo}><Icon name="undo" /></button>
        <button type="button" disabled={!next} onClick={redo} title={`${w.redo} (Ctrl+Shift+Z)`} aria-label={w.redo} className="mirrored"><Icon name="undo" /></button>
        <button type="button" className="show" onClick={() => useSign.setState({ replay: replay ? 0 : performance.now(), picked: [], editing: null })}><Icon name="play" /><span>{replay ? w.stop : w.replay}</span></button>
        <Drop className="out" label={<span>{w.export}</span>} icon={<Icon name="save" size={20} />}>
          {(close) => (
            <div className="export">
              <label className="tick"><input type="checkbox" checked={only && some} disabled={!some} onChange={(e) => setOnly(e.target.checked)} />{w.only}</label>
              <button type="button" onClick={() => { saveFile(new Blob([toSvg(list(), doc.light, name)], { type: "image/svg+xml" }), `${name}.svg`); say(w.saved); close(); }}>{w.svg}</button>
              <div>{w.png}{[1, 2, 4].map((k) => <button key={k} type="button" onClick={() => { void save(k); close(); }}>{k}×</button>)}</div>
              <button type="button" onClick={() => { navigator.clipboard.writeText(toSvg(list(), doc.light, name)).then(() => say(w.copied), () => say(w.failed)); close(); }}>{w.copy}</button>
            </div>
          )}
        </Drop>
      </div>
    </header>
  );
}
