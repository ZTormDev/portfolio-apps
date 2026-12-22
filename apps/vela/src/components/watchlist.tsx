"use client";

import { SYMBOLS, type Asset } from "@/lib/binance";
import { fmt, fmtPct } from "@/lib/format";
import type { Copy, Lang } from "@/lib/i18n";
import { useMarket } from "@/lib/store";
import { PanelTitle } from "./book";
import { C } from "./theme";

function Spark({ data, up }: { data?: number[]; up: boolean }) {
  if (!data || data.length < 2) return <span className="h-6 w-14" />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 56},${22 - ((v - min) / (max - min || 1)) * 20}`).join(" ");
  return (
    <svg width="56" height="24" viewBox="0 0 56 24" aria-hidden="true" className="shrink-0">
      <polyline points={pts} fill="none" stroke={up ? C.up : C.down} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function Watchlist({ t, lang }: { t: Copy; lang: Lang }) {
  const current = useMarket((s) => s.asset);
  const tickers = useMarket((s) => s.tickers);
  const sparks = useMarket((s) => s.sparks);
  const filters = useMarket((s) => s.filters);
  const pick = (a: Asset) => useMarket.setState({ asset: a });

  return (
    <section className="flex h-full min-h-0 flex-col">
      <PanelTitle>{t.markets}</PanelTitle>
      <div className="grid grid-cols-[1fr_auto] px-3 pb-1 font-mono text-[10px] uppercase tracking-wider text-muted">
        <span>{t.pair}</span>
        <span>
          {t.price} / {t.change}
        </span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {SYMBOLS.map((a) => {
          const tk = tickers[a];
          const up = (tk?.change ?? 0) >= 0;
          return (
            <li key={a}>
              <button
                type="button"
                onClick={() => pick(a)}
                aria-current={a === current}
                className={`flex w-full items-center gap-2 border-l-2 px-3 py-2 text-left transition-colors ${
                  a === current ? "border-accent bg-white/[0.045]" : "border-transparent hover:bg-white/[0.025]"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">
                    {a}
                    <span className="text-muted">/USDT</span>
                  </span>
                </span>
                <Spark data={sparks[a]} up={up} />
                <span className="w-[76px] text-right font-mono text-[11.5px] tabular-nums leading-tight">
                  <span className="block">{tk ? fmt(lang, tk.last, filters[a]?.priceDp ?? 2) : "—"}</span>
                  <span className={up ? "text-up" : "text-down"}>{tk ? fmtPct(lang, tk.change) : ""}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
