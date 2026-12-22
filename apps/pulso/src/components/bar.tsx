"use client";

import { PRESETS } from "@/engine/presets";
import { isBlank } from "@/engine/song";
import { sound } from "@/lib/audio";
import { DYES } from "@/lib/dyes";
import { words } from "@/lib/i18n";
import { pack } from "@/lib/share";
import { doClear, doVary, edit, load, redo, setBpm, turnTo, undo, useLoom } from "@/lib/store";
import { Icon } from "./icon";

const give = (blob: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
const say = (said: "shared" | null) => {
  useLoom.setState({ said });
  setTimeout(() => useLoom.setState({ said: null }), 2200);
};

export function Bar() {
  const { lang, song, view, live, playing, chain, rec, past, future, busy, said } = useLoom();
  const w = words[lang];
  const at = PRESETS.findIndex((p) => p.name === song.name);
  const file = song.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-");

  const share = async () => {
    const url = `${location.origin}${location.pathname}${lang === "en" ? "?lang=en" : ""}#t=${pack(song)}`;
    history.replaceState(null, "", url);
    await navigator.clipboard.writeText(url).then(() => say("shared"), () => {});
  };
  const wav = async () => {
    useLoom.setState({ busy: "wav" });
    try {
      give(await sound.wav(song, view, chain), `pulso-${file}.wav`);
    } finally {
      useLoom.setState({ busy: null });
    }
  };
  const cloth = () => {
    useLoom.setState({ busy: "cloth" });
    addEventListener(
      "cloth-ready",
      (e) => {
        const blob = (e as CustomEvent<Blob | null>).detail;
        if (blob) give(blob, `pulso-${file}.jpg`);
        useLoom.setState({ busy: null });
      },
      { once: true },
    );
    dispatchEvent(new Event("cloth-picture"));
  };

  return (
    <div className="bar">
      <button type="button" className="play" onClick={() => void sound.toggle()} aria-label={playing ? w.stop : w.play} title={`${playing ? w.stop : w.play} (${w.playHint})`}>
        <Icon name={playing ? "stop" : "play"} size={24} />
      </button>
      <label className="song">
        <span className="sr-only">{w.preset}</span>
        <select value={at} onChange={(e) => load(PRESETS[Number(e.target.value)])}>
          {at < 0 && <option value={-1}>{song.name}</option>}
          {PRESETS.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="tempo" role="group" aria-label={w.tempo}>
        <button type="button" onClick={() => setBpm(song.bpm - 1)} aria-label={w.slower}>
          <Icon name="minus" />
        </button>
        <output onWheel={(e) => setBpm(song.bpm - Math.sign(e.deltaY))}>{song.bpm}</output>
        <button type="button" onClick={() => setBpm(song.bpm + 1)} aria-label={w.faster}>
          <Icon name="plus" />
        </button>
      </div>
      <div className="keys">
        <select aria-label={w.key} value={song.root} onChange={(e) => edit((s) => void (s.root = Number(e.target.value)))}>
          {w.notes.map((n, i) => (
            <option key={n} value={i}>
              {n}
            </option>
          ))}
        </select>
        <select aria-label={w.scales.join(", ")} value={song.scale} onChange={(e) => edit((s) => void (s.scale = Number(e.target.value)))}>
          {w.scales.map((n, i) => (
            <option key={n} value={i}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div className="patterns" role="group" aria-label={w.pattern}>
        {["A", "B", "C", "D"].map((n, i) => (
          <button key={n} type="button" aria-pressed={view === i} data-live={playing && live === i} data-empty={isBlank(song.patterns[i])} onClick={() => turnTo(i)}>
            {n}
          </button>
        ))}
        <button type="button" className="tool" aria-pressed={chain} title={w.chainHint} onClick={() => useLoom.setState({ chain: !chain })}>
          <Icon name="chain" />
          <span>{w.chain}</span>
        </button>
      </div>
      <button type="button" className="tool" title={w.varyHint} onClick={doVary}>
        <Icon name="vary" />
        <span>{w.vary}</span>
      </button>
      <button type="button" className="tool rec" aria-pressed={rec} title={w.recordHint} onClick={() => useLoom.setState({ rec: !rec })}>
        <Icon name="rec" />
        <span>{w.record}</span>
      </button>
      <button type="button" className="tool wipe" onClick={doClear} title={w.clear}>
        <Icon name="clear" />
        <span>{w.clear}</span>
      </button>
      <div className="flex">
        <button type="button" className="tool" disabled={!past.length} onClick={undo} aria-label={w.undo} title={w.undo}>
          <Icon name="undo" />
        </button>
        <button type="button" className="tool" disabled={!future.length} onClick={redo} aria-label={w.redo} title={w.redo}>
          <Icon name="redo" />
        </button>
      </div>
      <div className="dyes" role="radiogroup" aria-label={w.dye}>
        {DYES.map((d, i) => (
          <button key={d.warp} type="button" role="radio" aria-checked={song.dye === i} aria-label={d.name[lang]} title={d.name[lang]} style={{ background: `linear-gradient(135deg, ${d.weft} 50%, ${d.threads[8]} 50%, ${d.threads[8]} 68%, ${d.threads[0]} 68%)` }} onClick={() => edit((s) => void (s.dye = i), "dye")} />
        ))}
      </div>
      <div className="ends">
        <button type="button" className="tool" title={w.share} onClick={() => void share()}>
          <Icon name="link" />
          <span>{said === "shared" ? w.shared : w.share}</span>
        </button>
        <button type="button" className="tool" disabled={!!busy} title={w.wav} onClick={() => void wav()}>
          <Icon name="wave" />
          <span>{busy === "wav" ? w.working : w.wav}</span>
        </button>
        <button type="button" className="tool" disabled={!!busy} title={w.cloth} onClick={cloth}>
          <Icon name="cloth" />
          <span>{busy === "cloth" ? w.working : w.cloth}</span>
        </button>
      </div>
      {said === "noAudio" && (
        <p role="alert" className="basis-full font-semibold">
          {w.noAudio}
        </p>
      )}
    </div>
  );
}
