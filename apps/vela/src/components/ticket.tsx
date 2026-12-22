"use client";

import { useEffect, useState } from "react";
import { fmt, fmtPct, fmtUsd } from "@/lib/format";
import type { Copy, Lang } from "@/lib/i18n";
import { available, FEE, START_CASH, useMarket, usePaper, type Side } from "@/lib/store";
import { PanelTitle } from "./book";

export function Ticket({ t, lang, onToast }: { t: Copy; lang: Lang; onToast: (msg: string, tone: "ok" | "err") => void }) {
  const asset = useMarket((s) => s.asset);
  const last = useMarket((s) => s.last);
  const bestBid = useMarket((s) => s.bids[0]?.[0] ?? 0);
  const bestAsk = useMarket((s) => s.asks[0]?.[0] ?? 0);
  const picked = useMarket((s) => s.pickedPrice);
  const f = useMarket((s) => s.filters[s.asset]);
  const paper = usePaper();
  const [side, setSide] = useState<Side>("buy");
  const [type, setType] = useState<"market" | "limit">("market");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const pdp = f?.priceDp ?? 2;
  const qdp = f?.qtyDp ?? 4;

  // a click on the order book switches to a limit order at that price
  useEffect(() => {
    if (picked === null) return;
    const id = requestAnimationFrame(() => {
      setType("limit");
      setPrice(picked.toFixed(pdp));
      useMarket.setState({ pickedPrice: null });
    });
    return () => cancelAnimationFrame(id);
  }, [picked, pdp]);

  // reset the form when the symbol changes
  const [prevAsset, setPrevAsset] = useState(asset);
  if (prevAsset !== asset) {
    setPrevAsset(asset);
    setPrice("");
    setQty("");
  }

  const av = available(paper, asset);
  const execPrice = type === "market" ? (side === "buy" ? bestAsk || last : bestBid || last) : Number(price.replace(",", ".")) || last;
  const q = Number(qty.replace(",", "."));
  const total = execPrice * q;

  const setPct = (p: number) => {
    if (!execPrice) return;
    const raw = side === "buy" ? (av.cash * p) / (execPrice * (1 + FEE)) : av.qty * p;
    const step = f?.step ?? 10 ** -qdp;
    setQty((Math.floor(raw / step) * step).toFixed(qdp));
  };

  const submit = () => {
    const err = type === "market" ? paper.market(asset, side, q, execPrice) : paper.limit(asset, side, q, execPrice);
    if (err) return onToast(err === "funds" ? t.funds : t.invalid, "err");
    onToast(type === "market" ? `${t.filled} · ${side === "buy" ? t.buy : t.sell} ${fmt(lang, q, qdp)} ${asset}` : t.placed, "ok");
    setQty("");
  };

  // account equity at mark prices
  const tickers = useMarket((s) => s.tickers);
  let equity = paper.cash;
  for (const [a, h] of Object.entries(paper.holdings)) equity += (h?.qty ?? 0) * (tickers[a as keyof typeof tickers]?.last ?? 0);
  const pnl = equity / START_CASH - 1;

  const field = "flex items-center border border-line bg-bg focus-within:border-white/30";
  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-auto">
      <PanelTitle>
        {t.demo}
      </PanelTitle>
      <div className="mx-3 border border-line bg-bg p-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{t.equity}</p>
        <p className="mt-1 font-mono text-2xl tabular-nums tracking-tight">{fmtUsd(lang, equity)}</p>
        <p className={`font-mono text-xs tabular-nums ${pnl >= 0 ? "text-up" : "text-down"}`}>{fmtPct(lang, pnl)}</p>
      </div>

      <div className="mx-3 mt-3 grid grid-cols-2 border border-line p-0.5">
        {(["buy", "sell"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSide(s)}
            className={`py-2 text-[13px] font-medium transition-colors ${
              side === s ? (s === "buy" ? "bg-up text-black" : "bg-down text-black") : "text-muted hover:text-fg"
            }`}
          >
            {s === "buy" ? t.buy : t.sell}
          </button>
        ))}
      </div>
      <div className="mx-3 mt-3 flex gap-4 border-b border-line text-[12.5px]">
        {(["market", "limit"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setType(k);
              // limit orders start at the current price so the % buttons work right away
              if (k === "limit" && !price && last) setPrice(last.toFixed(pdp));
            }}
            className={`-mb-px border-b-2 pb-2 ${type === k ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
          >
            {k === "market" ? t.marketOrder : t.limitOrder}
          </button>
        ))}
      </div>

      <div className="mx-3 mt-3 space-y-2">
        <label className={field}>
          <span className="w-20 shrink-0 pl-3 text-[11.5px] text-muted">{t.price}</span>
          {type === "market" ? (
            <span className="flex-1 py-2.5 pr-3 text-right font-mono text-[13px] text-muted">{t.marketOrder}</span>
          ) : (
            <input
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={last ? last.toFixed(pdp) : ""}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-right font-mono text-[13px] tabular-nums outline-none placeholder:text-muted/50"
            />
          )}
          <span className="pr-3 pl-2 text-[11px] text-muted">USDT</span>
        </label>
        <label className={field}>
          <span className="w-20 shrink-0 pl-3 text-[11.5px] text-muted">{t.amount}</span>
          <input
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="0"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-right font-mono text-[13px] tabular-nums outline-none placeholder:text-muted/50"
          />
          <span className="pr-3 pl-2 text-[11px] text-muted">{asset}</span>
        </label>
        <div className="grid grid-cols-4 gap-1">
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <button key={p} type="button" onClick={() => setPct(p)} className="border border-line py-1 font-mono text-[11px] text-muted hover:border-white/30 hover:text-fg">
              {p * 100}%
            </button>
          ))}
        </div>
      </div>

      <dl className="mx-3 mt-3 space-y-1 font-mono text-[11.5px]">
        <div className="flex justify-between">
          <dt className="text-muted">{t.available}</dt>
          <dd className="tabular-nums">{side === "buy" ? `${fmt(lang, av.cash, 2)} USDT` : `${fmt(lang, av.qty, qdp)} ${asset}`}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">{t.estimated}</dt>
          <dd className="tabular-nums">{total > 0 ? `${fmt(lang, total, 2)} USDT` : "—"}</dd>
        </div>
        <div className="flex justify-between text-muted">
          <dt>{t.fee}</dt>
          <dd className="tabular-nums">{total > 0 ? fmt(lang, total * FEE, 2) : "—"}</dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={submit}
        className={`mx-3 mt-3 py-3 text-sm font-semibold text-black transition-[filter] hover:brightness-110 active:brightness-95 ${side === "buy" ? "bg-up" : "bg-down"}`}
      >
        {side === "buy" ? t.buy : t.sell} {asset}
      </button>
      <p className="mx-3 mt-3 text-[11px] leading-relaxed text-muted">{t.demoNote}</p>
      <button
        type="button"
        onClick={paper.reset}
        className="mx-3 mb-3 mt-2 self-start font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted underline-offset-4 hover:text-fg hover:underline"
      >
        {t.reset}
      </button>
    </section>
  );
}
