"use client";

import type { Words } from "@/lib/i18n";
import { type Tool, useSign } from "@/lib/store";
import { setTool } from "@/lib/tools";
import { type Art, Icon } from "./icons";

const LIST: [Tool, string][] = [["pick", "V"], ["nodes", "A"], ["vine", "F"], ["brush", "B"], ["pen", "P"], ["shape", "S"], ["word", "T"], ["drop", "I"]];

export function Tools({ w }: { w: Words }) {
  const tool = useSign((s) => s.tool), shape = useSign((s) => s.shape), panel = useSign((s) => s.panel);
  const sheet = (p: "paint" | "layers") => useSign.setState({ panel: panel === p ? null : p });
  return (
    <nav className="tools" aria-label={w.signs}>
      {LIST.map(([t, k]) => (
        <button key={t} type="button" aria-pressed={tool === t} onClick={() => setTool(t)} title={`${w.tools[t]} (${k})`} data-tool={t}>
          <Icon name={(t === "shape" ? shape : t) as Art} size={30} />
          <span>{w.tools[t]}</span>
        </button>
      ))}
      <span className="only-small">
        <button type="button" aria-pressed={panel === "paint"} onClick={() => sheet("paint")}><i className="dab" /><span>{w.paint}</span></button>
        <button type="button" aria-pressed={panel === "layers"} onClick={() => sheet("layers")}><Icon name="group" size={28} /><span>{w.layers}</span></button>
      </span>
    </nav>
  );
}
