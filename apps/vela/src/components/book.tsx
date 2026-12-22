"use client";

import { memo } from "react";
import { fmt, fmtTime } from "@/lib/format";
import type { Copy, Lang } from "@/lib/i18n";
import { useMarket } from "@/lib/store";
import type { Level } from "@/lib/binance";

const ROWS = 14;

export function OrderBook({ t, lang }: { t: Copy; lang: Lang }) {
  const bids = useMarket((s) => s.bids);
  const asks = useMarket((s) => s.asks);
  const last = useMarket((s) => s.last);
  const dir = useMarket((s) => s.dir);
  const f = useMarket((s) => s.filters[s.asset]);
  const asset = useMarket((s) => s.asset);
  const pdp = f?.priceDp ?? 2;
  const qdp = Math.min(f?.qtyDp ?? 4, 5);

  const a = asks.slice(0, ROWS);
  const b = bids.slice(0, ROWS);
  const cum = (ls: Level[]) => {
    let s = 0;
    return ls.map(([, q]) => (s += q));
  };
  const ca = cum(a);
  const cb = cum(b);
  const max = Math.max(ca[ca.length - 1] ?? 0, cb[cb.length - 1] ?? 0) || 1;
  const spread = a[0] && b[0] ? a[0][0] - b[0][0] : 0;
  const bidVol = cb[cb.length - 1] ?? 0;
  const askVol = ca[ca.length - 1] ?? 0;
  const bidShare = bidVol + askVol ? bidVol / (bidVol + askVol) : 0.5;

  const pick = (price: number) => useMarket.setState({ pickedPrice: price });

  const row = (l: Level, total: number, side: "ask" | "bid", i: number) => (
    <button
      type="button"
      key={`${side}${i}`}
      onClick={() => pick(l[0])}
      className="relative grid h-[19px] w-full grid-cols-3 items-center px-3 text-right font-mono text-[11.5px] tabular-nums hover:bg-white/[0.04]"
    >
      <span
        className={`absolute inset-y-px right-0 ${side === "ask" ? "bg-down/12" : "bg-up/12"}`}
        style={{ width: `${(total / max) * 100}%` }}
      />
      <span className={`relative text-left ${side === "ask" ? "text-down" : "text-up"}`}>{fmt(lang, l[0], pdp)}</span>
      <span className="relative text-fg/85">{fmt(lang, l[1], qdp)}</span>
      <span className="relative text-muted">{fmt(lang, total, qdp)}</span>
    </button>
  );

  return (
    <section className="flex h-full min-h-0 flex-col">
      <PanelTitle>{t.book}</PanelTitle>
      <div className="grid grid-cols-3 px-3 pb-1 text-right font-mono text-[10px] uppercase tracking-wider text-muted">
        <span className="text-left">{t.price} (USDT)</span>
        <span>
          {t.amount} ({asset})
        </span>
        <span>{t.total}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
        {a
          .map((l, i) => row(l, ca[i], "ask", i))
          .reverse()}
      </div>
      <div className="flex items-baseline justify-between border-y border-line px-3 py-1.5">
        <span className={`font-mono text-lg tabular-nums ${dir < 0 ? "text-down" : "text-up"}`}>
          {last ? fmt(lang, last, pdp) : "—"} <span className="text-sm">{dir < 0 ? "↓" : "↑"}</span>
        </span>
        <span className="font-mono text-[10.5px] text-muted">
          {t.spread} {fmt(lang, spread, pdp)}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">{b.map((l, i) => row(l, cb[i], "bid", i))}</div>
      <div className="flex items-center gap-2 border-t border-line px-3 py-1.5 font-mono text-[10.5px]">
        <span className="text-up">B {Math.round(bidShare * 100)}%</span>
        <div className="flex h-1 flex-1 overflow-hidden bg-down/70">
          <div className="bg-up transition-[width] duration-300" style={{ width: `${bidShare * 100}%` }} />
        </div>
        <span className="text-down">{Math.round((1 - bidShare) * 100)}% S</span>
      </div>
    </section>
  );
}

export const Trades = memo(function Trades({ t, lang }: { t: Copy; lang: Lang }) {
  const trades = useMarket((s) => s.trades);
  const f = useMarket((s) => s.filters[s.asset]);
  const pdp = f?.priceDp ?? 2;
  const qdp = Math.min(f?.qtyDp ?? 4, 5);
  return (
    <section className="flex h-full min-h-0 flex-col">
      <PanelTitle>{t.trades}</PanelTitle>
      <div className="grid grid-cols-3 px-3 pb-1 text-right font-mono text-[10px] uppercase tracking-wider text-muted">
        <span className="text-left">{t.price}</span>
        <span>{t.amount}</span>
        <span>{t.time}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {trades.map((tr, i) => (
          <div
            key={tr.id}
            className={`grid h-[19px] grid-cols-3 items-center px-3 text-right font-mono text-[11.5px] tabular-nums ${i === 0 ? (tr.sell ? "animate-flash-down" : "animate-flash-up") : ""}`}
          >
            <span className={`text-left ${tr.sell ? "text-down" : "text-up"}`}>{fmt(lang, tr.price, pdp)}</span>
            <span className="text-fg/85">{fmt(lang, tr.qty, qdp)}</span>
            <span className="text-muted">{fmtTime(tr.time)}</span>
          </div>
        ))}
      </div>
    </section>
  );
});

export function PanelTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between px-3">
      <h2 className="text-[12.5px] font-medium tracking-[-0.01em] text-fg">{children}</h2>
      {right}
    </div>
  );
}
