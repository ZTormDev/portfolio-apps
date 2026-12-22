"use client";

import { useEffect } from "react";
import { type Words, words } from "@/lib/i18n";
import { loadDocs, useSign } from "@/lib/store";
import { onFont } from "@/lib/word";
import { Bumper } from "./bumper";
import { Layers } from "./layers";
import { Paint } from "./paint-panel";
import { Stage } from "./stage";
import { Dial, Strip, Writer } from "./strip";
import { Tools } from "./tools";
import { Top } from "./top";

export function Studio() {
  const es = useSign((s) => s.es), panel = useSign((s) => s.panel), w: Words = words[es ? "es" : "en"];

  useEffect(() => {
    document.documentElement.lang = es ? "es" : "en";
    document.title = es ? "Trazo: letreros pintados a pulso" : "Trazo: signs painted by hand";
  }, [es]);
  useEffect(() => {
    void loadDocs();
    // The sign paints itself once its letters are ready.
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let begun = calm;
    const begin = () => { if (!begun) { begun = true; useSign.setState({ replay: performance.now() }); } };
    const off = onFont(begin), late = setTimeout(begin, 1500);
    return () => { off(); clearTimeout(late); };
  }, []);

  return (
    <div className="bus">
      <Top w={w} />
      <Tools w={w} />
      <main className="window">
        <Stage>
          <Strip w={w} />
          <Dial w={w} />
          <Writer w={w} />
        </Stage>
      </main>
      <aside className="side" data-open={panel ?? undefined}>
        <Paint w={w} />
        <Layers w={w} />
      </aside>
      <Bumper w={w} />
    </div>
  );
}
