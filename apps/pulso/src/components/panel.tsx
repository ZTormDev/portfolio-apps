"use client";

import { CHANCE, TONAL, TRACKS, type Master } from "@/engine/song";
import { words } from "@/lib/i18n";
import { setKnob, setMaster, setMute, setSolo, setStep, useLoom } from "@/lib/store";
import { Bobbin } from "./bobbin";

const ALL: (keyof Master | "swing")[] = ["swing", "pump", "tape", "filter", "echo", "hall"];

export function Panel() {
  const { lang, track, step, song, view } = useLoom();
  const w = words[lang];
  const k = song.knobs[track];
  const s = step === null ? null : song.patterns[view][track][step];
  const solo = song.mute.every((m, i) => (i === track ? !m : m));
  const color = `var(--t${track})`;
  return (
    <aside className="panel">
      <div className="flex items-center gap-3">
        <h2>{w.tracks[track]}</h2>
        <button type="button" className="chip ml-auto" aria-pressed={song.mute[track]} onClick={() => setMute(track)}>
          {w.mute}
        </button>
        <button type="button" className="chip" aria-pressed={solo} onClick={() => setSolo(track)}>
          {w.solo}
        </button>
      </div>
      <div className="row">
        {w.knobs[track].map((n, i) => (
          <Bobbin key={TRACKS[track] + i} label={n} value={k[i]} color={color} change={(v) => setKnob(track, i, v)} />
        ))}
        {w.sends.map((n, i) => (
          <Bobbin key={TRACKS[track] + n} label={n} value={k[4 + i]} color={color} change={(v) => setKnob(track, 4 + i, v)} />
        ))}
      </div>
      <div className="stitch">
        {s && s.v && step !== null ? (
          <>
            <b>
              {w.step} {step + 1}
            </b>
            <Pick label={w.force} value={s.v} options={w.forces.map((n, i) => [i + 1, n])} set={(v) => setStep(track, step, { v })} />
            <Pick label={w.hits} value={s.r} options={[1, 2, 3, 4].map((n) => [n, String(n)])} set={(r) => setStep(track, step, { r })} />
            <Pick label={w.chance} value={s.p} options={CHANCE.map((c, i) => [i, `${c * 100}%`])} set={(p) => setStep(track, step, { p })} />
            {track === TONAL && (
              <button type="button" className="chip" aria-pressed={s.g} onClick={() => setStep(track, step, { g: !s.g })}>
                {w.glide}
              </button>
            )}
          </>
        ) : (
          <p>{w.noStep}</p>
        )}
      </div>
      <h2>{w.all}</h2>
      <div className="row">
        {ALL.map((n) => {
          const v = n === "swing" ? song.swing : song.master[n];
          const f = n === "filter" ? (Math.abs(v - 0.5) < 0.02 ? "0" : String(Math.round((v - 0.5) * 200))) : undefined;
          return <Bobbin key={n} label={w.master[n]} value={v} color="var(--weft)" change={(x) => setMaster(n, n === "filter" && Math.abs(x - 0.5) < 0.02 ? 0.5 : x)} text={f} />;
        })}
      </div>
    </aside>
  );
}

function Pick({ label, value, options, set }: { label: string; value: number; options: [number, string][]; set: (v: number) => void }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(Number(e.target.value))}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}
