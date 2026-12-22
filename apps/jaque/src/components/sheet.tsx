import { useEffect, useMemo, useRef } from "react";
import { localSan, type Copy } from "@/lib/i18n";
import { SYMBOL, winning, type Judged, type Mark } from "@/lib/review";
import { useGame } from "@/lib/store";

const ROW = 30;
const STRIP = 76;

const TONE: Record<Mark, string> = { brilliant: "text-sea", best: "", good: "", book: "", inaccuracy: "text-brick", mistake: "text-brick", blunder: "text-brick" };

/** A tournament score sheet whose last column is the evaluation, drawn downwards next to the moves. */
export function Sheet({ t, white, black, event, date, judged }: { t: Copy; white: string; black: string; event: string; date: string; judged: (Judged | null)[] }) {
  const { moves, ply, go, evals, lang, outcome, classic, gauge } = useGame();
  const box = useRef<HTMLDivElement>(null);
  const rows = Math.max(18, Math.ceil(moves.length / 2) + (moves.length % 2 === 0 ? 1 : 0));
  const result = outcome?.score ?? classic?.result ?? "";

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const y = Math.max(0, Math.ceil(ply / 2) - 1) * ROW;
    if (y < b.scrollTop + ROW || y > b.scrollTop + b.clientHeight - ROW * 3) b.scrollTo({ top: y - b.clientHeight / 2, behavior: "smooth" });
  }, [ply]);

  // the curve passes through the middle of each half move
  const { area, line, dot } = useMemo(() => {
    const pts = evals.flatMap((e, i) => (e ? [[(winning(e.cp) / 100) * STRIP, (i * ROW) / 2] as const] : []));
    if (!pts.length) return { area: "", line: "", dot: null };
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      d += `C${x0},${(y0 + y1) / 2} ${x1},${(y0 + y1) / 2} ${x1},${y1}`;
    }
    const e = evals[ply];
    return { area: `M0,${pts[0][1]}L${d.slice(1)}L0,${pts[pts.length - 1][1]}Z`, line: d, dot: e ? [(winning(e.cp) / 100) * STRIP, (ply * ROW) / 2] : null };
  }, [evals, ply]);
  const reached = Math.max(0, evals.length - 1) * (ROW / 2);

  const cell = (i: number) => {
    const m = moves[i];
    if (!m) return <span className="border-l border-rule" />;
    const j = judged[i];
    const on = ply === i + 1;
    return (
      <button type="button" onClick={() => go(i + 1)} aria-current={on ? "step" : undefined} className={`truncate border-l border-rule px-2.5 text-left font-display text-[15.5px] font-medium ${on ? "bg-ink text-paper" : "hover:bg-ink/10"}`}>
        {localSan(m.san, lang)}
        {j && SYMBOL[j.mark] && <b className={`ml-0.5 font-extrabold ${on ? "text-mustard" : TONE[j.mark]}`}>{SYMBOL[j.mark]}</b>}
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-paper text-ink">
      <div className="border-b-2 border-ink px-4 pb-3 pt-4">
        <p className="text-center font-display text-[17px] font-extrabold">{t.sheet}</p>
        <dl className="mt-2.5 grid grid-cols-[auto_1fr_auto_auto] items-baseline gap-x-2 gap-y-1.5 text-[13px]">
          {[
            [t.white, white, t.date, date],
            [t.black, black, t.result, result === "1/2-1/2" ? "½-½" : result],
          ].map(([a, b, c, d]) => (
            <div key={a} className="contents">
              <dt className="text-ink/70">{a}</dt>
              <dd className="truncate border-b border-rule font-semibold">{b}</dd>
              <dt className="pl-1 text-ink/70">{c}</dt>
              <dd className="min-w-[76px] border-b border-rule text-center font-semibold">{d || " "}</dd>
            </div>
          ))}
          <dt className="text-ink/70">{t.event}</dt>
          <dd className="col-span-3 truncate border-b border-rule font-semibold">{event}</dd>
        </dl>
      </div>
      <div ref={box} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain max-lg:max-h-[330px]">
        <div className="grid" style={{ gridTemplateColumns: `38px 1fr 1fr ${gauge ? STRIP : 0}px` }}>
          <div className="col-span-3 grid grid-cols-subgrid" style={{ gridAutoRows: ROW }}>
            {Array.from({ length: rows }, (_, r) => (
              <div key={r} className="col-span-3 grid grid-cols-subgrid border-b border-rule">
                <span className="self-center pr-2 text-right text-[12px] text-ink/65">{r + 1}</span>
                {cell(r * 2)}
                {cell(r * 2 + 1)}
              </div>
            ))}
          </div>
          {gauge && (
            <svg width={STRIP} height={rows * ROW} className="border-l-2 border-ink bg-paper" aria-hidden="true">
              <rect width={STRIP} height={reached} fill="#1d1510" />
              <path d={area} fill="#fff8e6" />
              <line x1={STRIP / 2} x2={STRIP / 2} y2={rows * ROW} stroke="#ad3a22" strokeOpacity="0.55" strokeDasharray="2 4" />
              <path d={line} fill="none" stroke="#ad3a22" strokeWidth="1.5" />
              {dot && <circle cx={Math.min(STRIP - 5, Math.max(5, dot[0]))} cy={Math.max(5, dot[1])} r="5" fill="#ad3a22" stroke="#fff8e6" strokeWidth="1.5" />}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
