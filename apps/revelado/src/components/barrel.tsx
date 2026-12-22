"use client";
import { useCallback } from "react";
import { useT } from "@/lib/i18n";
import { drawFront, drawGrip, drawMount } from "@/lib/metal";
import { RING, RINGS, format, type Ring } from "@/lib/params";
import { useLab } from "@/lib/store";
import { Dial, Metal, useSize } from "./dial";

const GROUPS: { id: Ring["group"]; inset: string }[] = [
  { id: "light", inset: "3%" },
  { id: "color", inset: "0%" },
  { id: "detail", inset: "2.2%" },
  { id: "print", inset: "5%" },
];

function Control({ ring, height }: { ring: Ring; height: number }) {
  const t = useT();
  const value = useLab((s) => s.edit.rings[ring.id]);
  const lang = useLab((s) => s.lang);
  const lit = useLab((s) => s.strip === ring.id);
  const none = useLab((s) => ring.id === "film" && s.edit.stock === "none");
  const { change, set } = useLab.getState();
  const put = useCallback((v: number) => change((e) => ({ ...e, rings: { ...e.rings, [ring.id]: v } }), ring.id), [change, ring.id]);
  return (
    <div style={{ opacity: none ? 0.55 : 1 }}>
      <Dial
        label={ring.name[lang]}
        value={value}
        text={format(ring, value, lang)}
        scale={ring}
        lit={lit}
        height={height}
        onChange={put}
        onReset={() => put(ring.base)}
        onFocus={() => set({ ring: ring.id })}
        onLabel={() => set({ strip: lit ? null : ring.id, ring: ring.id, tool: "none", split: null })}
        labelTitle={t("strip")}
      />
    </div>
  );
}

/** Every adjustment of the photo, on one lens. */
export function Barrel({ fit }: { fit?: boolean }) {
  const [box, { h }] = useSize<HTMLDivElement>();
  // as long as the window allows, so all the rings are at hand
  const each = fit && h ? Math.max(27, Math.min(46, (h - 134) / RINGS.length)) : 39;
  const front = useCallback((c: CanvasRenderingContext2D, w: number, h: number, font: string) => drawFront(c, w, h, font, "REVELADO  50 mm  1:1.4"), []);
  const grips = [
    useCallback((c: CanvasRenderingContext2D, w: number, h: number) => drawGrip(c, w, h), []),
    useCallback((c: CanvasRenderingContext2D, w: number, h: number) => drawGrip(c, w, h, 2), []),
    useCallback((c: CanvasRenderingContext2D, w: number, h: number) => drawGrip(c, w, h, 4), []),
  ];
  const mount = useCallback((c: CanvasRenderingContext2D, w: number, h: number) => drawMount(c, w, h), []);
  return (
    <div ref={box} className={fit ? "min-h-0 flex-1" : ""}>
    <div className="barrel">
      <Metal height={44} paint={front} />
      {GROUPS.map((g, i) => (
        <div key={g.id}>
          {i > 0 && <Metal height={18} paint={grips[i - 1]} className="mx-[-1%]" />}
          <div style={{ marginInline: g.inset }}>
            {RINGS.filter((r) => r.group === g.id).map((r) => (
              <Control key={r.id} ring={RING[r.id]} height={each} />
            ))}
          </div>
        </div>
      ))}
      <Metal height={36} paint={mount} className="mx-[7%]" />
    </div>
    </div>
  );
}
