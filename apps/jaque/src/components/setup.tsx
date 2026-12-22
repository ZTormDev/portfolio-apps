import type { Color } from "chess.js";
import { LEVELS } from "@/lib/engine";
import type { Copy } from "@/lib/i18n";
import type { Sprites } from "@/lib/sprites";

type Side = Color | "r";

export function Setup({ t, level, side, sprites, onLevel, onSide, onStart }: { t: Copy; level: number; side: Side; sprites: Sprites | null; onLevel: (n: number) => void; onSide: (s: Side) => void; onStart: () => void }) {
  const { key, elo } = LEVELS[level];
  return (
    <section>
      <h2 className="font-display text-[19px] font-extrabold">{t.challenge}</h2>
      <label className="mt-2.5 block">
        <span className="flex items-baseline justify-between text-[15px] font-semibold">
          {t.levels[key]}
          <span className="font-normal">{level === LEVELS.length - 1 ? `${elo}+` : `≈ ${elo}`} Elo</span>
        </span>
        <input type="range" min={0} max={LEVELS.length - 1} value={level} onChange={(e) => onLevel(Number(e.target.value))} aria-valuetext={t.levels[key]} className="dial mt-1.5 w-full" />
      </label>
      <div className="mt-2.5 grid grid-cols-3 border-2 border-ink" role="radiogroup" aria-label={t.promote}>
        {(["w", "b", "r"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={side === c}
            onClick={() => onSide(c)}
            className={`flex flex-col items-center pb-1.5 text-[13px] font-semibold [&+&]:border-l-2 [&+&]:border-ink ${side === c ? "bg-paper" : "hover:bg-paper/35"}`}
          >
            <span className="flex h-14 items-end justify-center pt-1">
              {/* eslint-disable @next/next/no-img-element -- drawn at runtime */}
              {sprites && c !== "r" && <img src={sprites[`${c}k`]} alt="" className="size-14" />}
              {sprites && c === "r" && (
                <>
                  <img src={sprites.wn} alt="" className="-mr-5 size-14" />
                  <img src={sprites.bn} alt="" className="size-14" />
                </>
              )}
              {/* eslint-enable @next/next/no-img-element */}
            </span>
            {{ w: t.white, b: t.black, r: t.random }[c]}
          </button>
        ))}
      </div>
      <button type="button" onClick={onStart} className="mt-2.5 w-full bg-ink px-5 py-3 font-display text-[17px] font-bold text-mustard hover:bg-brick hover:text-paper">
        {t.start}
      </button>
    </section>
  );
}
