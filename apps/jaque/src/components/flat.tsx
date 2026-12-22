import type { Color, Square } from "chess.js";
import { place } from "@/lib/timeline";
import type { Copy } from "@/lib/i18n";
import type { Sprites } from "@/lib/sprites";
import type { Arrow, BoardProps } from "./scene";

/** The same board seen flat: plain buttons, so it also works with a keyboard and a screen reader. */
export function Flat({ board, sprites, arrows, flipped, t }: { board: BoardProps; sprites: Sprites | null; arrows: Arrow[]; flipped: boolean; t: Copy }) {
  const { men, targets, selected, last, check, movable, onSelect, onMove } = board;
  const on = new Map(men.flatMap((m) => (m.square ? [[m.square, m] as const] : [])));
  const at = (s: Square) => {
    const [x, z] = place(s);
    return flipped ? [3.5 - x, 3.5 - z] : [x + 3.5, z + 3.5];
  };
  const order = [..."87654321"].flatMap((r) => [..."abcdefgh"].map((f) => `${f}${r}` as Square));
  if (flipped) order.reverse();
  const names: Record<Color, string> = { w: t.white, b: t.black };

  const press = (s: Square) => {
    const m = on.get(s);
    if (selected && targets.has(s)) onMove(selected, s);
    else if (m && movable(m)) onSelect(selected === s ? null : s);
    else onSelect(null);
  };

  return (
    <div className="relative aspect-square w-full border-[10px] border-[#221511] bg-[#221511] shadow-[0_18px_40px_rgb(60_30_0/0.45)]" role="group" aria-label={t.board}>
      <div className="grid size-full grid-cols-8 grid-rows-8">
        {order.map((s, i) => {
          const m = on.get(s);
          const light = (s.charCodeAt(0) + Number(s[1])) % 2 === 0 ? false : true;
          const mark = selected === s ? "bg-[#3c78aa]" : last?.includes(s) ? (light ? "bg-[#f3c257]" : "bg-[#d08b26]") : light ? "bg-[#ecdcb6]" : "bg-[#ad3a22]";
          return (
            <button key={s} type="button" onClick={() => press(s)} aria-label={`${s}${m ? `, ${t.pieces[m.type]}, ${names[m.color]}` : ""}`} aria-pressed={selected === s} className={`relative ${mark} focus-visible:z-10`}>
              {i % 8 === 0 && <span className={`absolute left-1 top-0.5 text-[11px] font-semibold ${light ? "text-[#ad3a22]" : "text-[#ecdcb6]"}`}>{s[1]}</span>}
              {i > 55 && <span className={`absolute bottom-0.5 right-1 text-[11px] font-semibold ${light ? "text-[#ad3a22]" : "text-[#ecdcb6]"}`}>{s[0]}</span>}
              {check === s && <span className="absolute inset-0 bg-[radial-gradient(circle,rgb(255_200_60)_10%,transparent_70%)]" />}
              {targets.has(s) && <span className={targets.get(s) ? "absolute inset-[6%] rounded-full border-[5px] border-sea" : "absolute inset-[34%] rounded-full bg-sea"} />}
            </button>
          );
        })}
      </div>
      {sprites &&
        men.map(
          (m) =>
            m.square && (
              // eslint-disable-next-line @next/next/no-img-element -- drawn at runtime
              <img
                key={m.id}
                src={sprites[`${m.color}${m.type}`]}
                alt=""
                draggable={false}
                className="pointer-events-none absolute left-0 top-0 size-[12.5%] transition-transform duration-300 ease-[cubic-bezier(.65,0,.35,1)]"
                style={{ transform: `translate(${at(m.square)[0] * 100}%, ${at(m.square)[1] * 100}%)` }}
              />
            ),
        )}
      <svg viewBox="0 0 8 8" className="pointer-events-none absolute inset-0 size-full">
        {arrows.map((a, i) => {
          const [x0, y0] = at(a.from).map((v) => v + 0.5);
          const [x1, y1] = at(a.to).map((v) => v + 0.5);
          const w = 0.06 + 0.05 * a.weight;
          const len = Math.hypot(x1 - x0, y1 - y0);
          return (
            <path
              key={i}
              transform={`translate(${x0} ${y0}) rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI})`}
              d={`M0.3,${-w}H${len - 0.4}L${len - 0.46},${-w * 2.9}L${len - 0.05},0L${len - 0.46},${w * 2.9}L${len - 0.4},${w}H0.3Z`}
              fill="#1f4e79"
              opacity={0.45 + 0.45 * a.weight}
            />
          );
        })}
      </svg>
    </div>
  );
}
