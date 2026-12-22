"use client";

import { useMemo } from "react";
import { num, type Copy, type Lang } from "@/lib/i18n";
import { gutenbergRichter, type Quake } from "@/lib/quakes";

const W = 332;
const H = 168;
const L = 42;
const B = 22;
const M0 = 2.5;
const M1 = 8;
const X = (m: number) => L + ((m - M0) / (M1 - M0)) * (W - L - 6);

/** Cumulative frequency–magnitude plot with its Gutenberg–Richter fit. */
export function Gutenberg({ quakes, t, lang }: { quakes: Quake[]; t: Copy; lang: Lang }) {
  const { points, fit, top } = useMemo(() => {
    const pts: { m: number; n: number }[] = [];
    for (let i = 25; i <= 80; i++) {
      const m = i / 10;
      const n = quakes.reduce((s, q) => s + (q.mag >= m - 0.05 ? 1 : 0), 0);
      if (n) pts.push({ m, n });
    }
    const f = gutenbergRichter(quakes);
    return { points: pts, fit: f, top: Math.ceil(Math.log10(Math.max(quakes.length, 10))) };
  }, [quakes]);

  const Y = (log: number) => 6 + (1 - log / top) * (H - B - 6);
  const mEnd = fit ? Math.min(M1, fit.a / fit.b) : 0;
  // below this magnitude the fit predicts more events than the chart can show: small quakes go undetected
  const mStart = fit ? Math.max(M0, (fit.a - top) / fit.b) : 0;

  return (
    <section className="border-t border-rule px-5 py-4">
      <h2 className="text-[13px] font-semibold">{t.gr}</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={t.grAxis}>
        {Array.from({ length: top + 1 }, (_, i) => (
          <g key={i}>
            <line x1={L} x2={W} y1={Y(i)} y2={Y(i)} stroke="#c3cdc8" strokeWidth={i ? 0.6 : 1} />
            <text x={L - 6} y={Y(i) + 3.5} textAnchor="end" fontSize="10" fill="#55655f">
              {num(lang, 10 ** i)}
            </text>
          </g>
        ))}
        {[3, 4, 5, 6, 7, 8].map((m) => (
          <text key={m} x={X(m)} y={H - 6} textAnchor={m === 8 ? "end" : "middle"} fontSize="10" fill="#55655f">
            M {m}
          </text>
        ))}
        {fit && <line x1={X(mStart)} y1={Y(fit.a - fit.b * mStart)} x2={X(mEnd)} y2={Y(fit.a - fit.b * mEnd)} stroke="#e8391a" strokeWidth="1.5" />}
        {points.map((p) => (
          <rect key={p.m} x={X(p.m) - 1.7} y={Y(Math.log10(p.n)) - 1.7} width="3.4" height="3.4" fill="#10201d" />
        ))}
      </svg>
      <p className="mt-1.5 text-[12px] leading-snug text-soft">
        {fit ? (
          <>
            <strong className="font-semibold text-ink">b = {num(lang, fit.b, 2)}</strong> · {t.grNote.replace("{x}", num(lang, 10 ** fit.b, 1))}
          </>
        ) : (
          t.few
        )}
      </p>
    </section>
  );
}
