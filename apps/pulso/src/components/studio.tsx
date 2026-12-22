"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DYES, onTop } from "@/lib/dyes";
import { words } from "@/lib/i18n";
import { sound } from "@/lib/audio";
import { unpack } from "@/lib/share";
import { choose, redo, undo, useLoom, write } from "@/lib/store";
import { TRACKS, TONAL } from "@/engine/song";
import { Bar } from "./bar";
import { Grid } from "./grid";
import { Loom } from "./loom";
import { Panel } from "./panel";
import { Tag } from "./tag";

const KEYS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"];

export function Studio() {
  const params = useSearchParams();
  const [first] = useState(() => ({ lang: params.get("lang") === "en" ? ("en" as const) : ("es" as const), code: location.hash.startsWith("#t=") ? location.hash.slice(3) : "" }));
  const lang = useLoom((s) => s.lang);
  const dye = useLoom((s) => DYES[s.song.dye]);
  const [works] = useState(() => !!document.createElement("canvas").getContext("webgl2"));
  const w = words[lang];

  useEffect(() => {
    document.documentElement.lang = first.lang;
    const song = first.code ? unpack(first.code, words[first.lang].mine) : null;
    useLoom.setState({ lang: first.lang, ...(song ? { song } : {}) });
  }, [first]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.code === "KeyZ") {
          e.preventDefault();
          (e.shiftKey ? redo : undo)();
        } else if (e.code === "KeyY") {
          e.preventDefault();
          redo();
        }
        return;
      }
      if (e.altKey || e.repeat) return;
      if (e.code === "Space" && t.tagName !== "BUTTON") {
        e.preventDefault();
        void sound.toggle();
      }
      if (/^Digit[1-9]$/.test(e.code)) choose(Number(e.code[5]) - 1);
      const k = KEYS.indexOf(e.code);
      if (k >= 0) {
        const { track, rec, playing } = useLoom.getState();
        const n = track < TONAL ? 0 : k;
        void sound.touch(track, n);
        if (rec && playing) write(track, sound.nearest, n);
      }
    };
    // a click should not leave the space bar tied to that button
    const up = (e: MouseEvent) => {
      const a = document.activeElement;
      if (e.detail > 0 && a instanceof HTMLButtonElement) a.blur();
    };
    addEventListener("keydown", down);
    addEventListener("click", up);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("click", up);
    };
  }, []);

  const vars = {
    "--weft": dye.weft, "--on-weft": onTop(dye.weft), "--warp": dye.warp, "--accent": dye.accent,
    ...Object.fromEntries(TRACKS.map((t, i) => [`--t${i}`, dye.threads[i]])),
  } as React.CSSProperties;

  return (
    <main className="studio" style={vars}>
      <div className="loom">
        {works ? <Loom /> : <p className="m-auto max-w-sm p-8 text-center text-lg text-white">{w.noGl}</p>}
        <Tag />
      </div>
      <section className="paper">
        <Bar />
        <div className="desk">
          <Grid />
          <Panel />
        </div>
      </section>
    </main>
  );
}
