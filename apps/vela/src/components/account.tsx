"use client";

import { useState } from "react";
import type { Asset } from "@/lib/binance";
import { fmt, fmtPct, fmtUsd } from "@/lib/format";
import type { Copy, Lang } from "@/lib/i18n";
import { useMarket, usePaper } from "@/lib/store";

type Tab = "positions" | "orders" | "history";

export function Account({ t, lang }: { t: Copy; lang: Lang }) {
  const [tab, setTab] = useState<Tab>("positions");
  const { holdings, orders, fills, cancel } = usePaper();
  const tickers = useMarket((s) => s.tickers);
  const filters = useMarket((s) => s.filters);
  const qdp = (a: Asset) => Math.min(filters[a]?.qtyDp ?? 4, 6);
  const pdp = (a: Asset) => filters[a]?.priceDp ?? 2;
  const setAsset = (a: Asset) => useMarket.setState({ asset: a });

  const counts: Record<Tab, number> = { positions: Object.keys(holdings).length, orders: orders.length, history: fills.length };
  const th = "px-3 py-1.5 text-right font-normal first:text-left";
  const td = "px-3 py-1.5 text-right tabular-nums first:text-left";

  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-end gap-5 border-b border-line px-3 text-[12.5px]">
        {(["positions", "orders", "history"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 pb-2 ${tab === k ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
          >
            {k === "positions" ? t.positions : k === "orders" ? t.openOrders : t.history}
            <span className="ml-1.5 font-mono text-[10.5px] text-muted">{counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[560px] font-mono text-[11.5px]">
          {tab === "positions" && (
            <>
              <thead className="sticky top-0 bg-panel text-muted">
                <tr>
                  {[t.asset, t.amount, t.avgCost, t.mark, t.value, t.pnl].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(Object.entries(holdings) as [Asset, { qty: number; cost: number }][]).map(([a, h]) => {
                  const mark = tickers[a]?.last ?? 0;
                  const value = h.qty * mark;
                  const pnl = value - h.cost;
                  return (
                    <tr key={a} className="border-t border-line/60 hover:bg-white/[0.03]">
                      <td className={td}>
                        <button type="button" onClick={() => setAsset(a)} className="font-sans text-[12.5px] font-medium hover:text-accent">
                          {a}
                        </button>
                      </td>
                      <td className={td}>{fmt(lang, h.qty, qdp(a))}</td>
                      <td className={td}>{fmt(lang, h.cost / h.qty, pdp(a))}</td>
                      <td className={td}>{fmt(lang, mark, pdp(a))}</td>
                      <td className={td}>{fmtUsd(lang, value)}</td>
                      <td className={`${td} ${pnl >= 0 ? "text-up" : "text-down"}`}>
                        {pnl >= 0 ? "+" : ""}
                        {fmt(lang, pnl, 2)} ({fmtPct(lang, h.cost ? pnl / h.cost : 0)})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </>
          )}
          {tab === "orders" && (
            <>
              <thead className="sticky top-0 bg-panel text-muted">
                <tr>
                  {[t.time, t.pair, t.side, t.price, t.amount, ""].map((h, i) => (
                    <th key={i} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-line/60 hover:bg-white/[0.03]">
                    <td className={td}>{new Date(o.time).toLocaleTimeString("en-GB")}</td>
                    <td className={td}>{o.asset}/USDT</td>
                    <td className={`${td} ${o.side === "buy" ? "text-up" : "text-down"}`}>
                      {o.side === "buy" ? t.buy : t.sell} · {t.limitOrder}
                    </td>
                    <td className={td}>{fmt(lang, o.price, pdp(o.asset))}</td>
                    <td className={td}>{fmt(lang, o.qty, qdp(o.asset))}</td>
                    <td className={td}>
                      <button type="button" onClick={() => cancel(o.id)} className="text-muted hover:text-down">
                        {t.cancel}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </>
          )}
          {tab === "history" && (
            <>
              <thead className="sticky top-0 bg-panel text-muted">
                <tr>
                  {[t.time, t.pair, t.side, t.price, t.amount, t.total].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fills.map((f) => (
                  <tr key={f.id} className="border-t border-line/60 hover:bg-white/[0.03]">
                    <td className={td}>{new Date(f.time).toLocaleTimeString("en-GB")}</td>
                    <td className={td}>{f.asset}/USDT</td>
                    <td className={`${td} ${f.side === "buy" ? "text-up" : "text-down"}`}>
                      {f.side === "buy" ? t.buy : t.sell} · {f.kind === "market" ? t.marketOrder : t.limitOrder}
                    </td>
                    <td className={td}>{fmt(lang, f.price, pdp(f.asset))}</td>
                    <td className={td}>{fmt(lang, f.qty, qdp(f.asset))}</td>
                    <td className={td}>{fmtUsd(lang, f.price * f.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </>
          )}
        </table>
        {counts[tab] === 0 && <p className="px-3 py-6 text-center text-[12px] text-muted">{t.empty}</p>}
      </div>
    </section>
  );
}
