"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchFilters,
  fetchKlines,
  fetchTickers,
  fetchTrades,
  INTERVALS,
  openMarketStream,
  openTickerStream,
  SYMBOLS,
  type Asset,
  type Interval,
  type Trade,
} from "@/lib/binance";
import { fmt, fmtCompact, fmtPct } from "@/lib/format";
import { T, type Lang } from "@/lib/i18n";
import { useMarket, usePaper } from "@/lib/store";
import { Account } from "./account";
import { OrderBook, Trades } from "./book";
import { Chart, type Indicators } from "./chart";
import { DepthChart } from "./depth";
import { Ticket } from "./ticket";
import { Watchlist } from "./watchlist";

const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/vela";
type Toast = { id: number; msg: string; tone: "ok" | "err" };

export default function Terminal({ initialLang, initialAsset, initialInterval }: { initialLang: Lang; initialAsset?: Asset; initialInterval?: Interval }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = T[lang];
  const asset = useMarket((s) => s.asset);
  const interval = useMarket((s) => s.interval);
  const [ind, setInd] = useState<Indicators>({ ema: true, bb: false, rsi: true });
  const [view, setView] = useState<"candles" | "depth">("candles");
  const [toasts, setToasts] = useState<Toast[]>([]);
  // frozen: the URL is rewritten below, which would otherwise re-run the one-time setup
  const [init] = useState({ asset: initialAsset, interval: initialInterval });

  const toast = useCallback((msg: string, tone: Toast["tone"]) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-2), { id, msg, tone }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 3200);
  }, []);

  // one-time setup: deep link, saved paper account, symbol filters, tickers and sparklines
  useEffect(() => {
    useMarket.setState({ ...(init.asset ? { asset: init.asset } : {}), ...(init.interval ? { interval: init.interval } : {}) });
    usePaper.persist.rehydrate();
    fetchFilters().then((filters) => useMarket.setState({ filters })).catch(() => {});
    fetchTickers().then((tickers) => useMarket.setState({ tickers })).catch(() => {});
    Promise.all(SYMBOLS.map((a) => fetchKlines(a, "1h", 24).then((k) => [a, k.map((c) => c.close)] as const).catch(() => [a, []] as const))).then(
      (rows) => useMarket.setState({ sparks: Object.fromEntries(rows) }),
    );
    return openTickerStream((tk) => useMarket.setState((s) => ({ tickers: { ...s.tickers, ...tk } })));
  }, [init]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // live market streams for the selected symbol; trades are batched and flushed ~8 times per second
  useEffect(() => {
    let buffer: Trade[] = [];
    useMarket.setState({ trades: [], bids: [], asks: [], status: "connecting" });
    const ctrl = new AbortController();
    fetchTrades(asset, ctrl.signal)
      .then((tr) => useMarket.setState((s) => (s.trades.length ? {} : { trades: tr, last: tr[0]?.price ?? s.last })))
      .catch(() => {});
    const close = openMarketStream(asset, interval, {
      onTrade: (tr) => buffer.push(tr),
      onBook: (bids, asks) => useMarket.setState({ bids, asks }),
      onKline: (kline) => useMarket.setState({ kline }),
      onStatus: (status) => useMarket.setState({ status }),
    });
    const flush = setInterval(() => {
      if (!buffer.length) return;
      const batch = buffer.reverse();
      buffer = [];
      const s = useMarket.getState();
      const price = batch[0].price;
      useMarket.setState({
        trades: [...batch, ...s.trades].slice(0, 60),
        last: price,
        dir: price > s.last ? 1 : price < s.last ? -1 : s.dir,
      });
      // resting paper orders crossed by these trades get filled
      const prices = batch.map((b) => b.price);
      const fills = [...usePaper.getState().match(asset, Math.min(...prices)), ...usePaper.getState().match(asset, Math.max(...prices))];
      const dp = s.filters[asset]?.priceDp ?? 2;
      for (const f of fills) toast(`${t.filled} · ${f.side === "buy" ? t.buy : t.sell} ${f.qty} ${f.asset} @ ${fmt(lang, f.price, dp)}`, "ok");
    }, 120);
    return () => {
      ctrl.abort();
      close();
      clearInterval(flush);
    };
  }, [asset, interval, toast, t, lang]);

  // tab title + shareable URL
  const last = useMarket((s) => s.last);
  const pdp = useMarket((s) => s.filters[s.asset]?.priceDp ?? 2);
  useEffect(() => {
    if (last) document.title = `${fmt(lang, last, pdp)} · ${asset}/USDT · Vela`;
  }, [last, asset, lang, pdp]);
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("s", asset);
    url.searchParams.set("i", interval);
    if (lang === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    window.history.replaceState(null, "", url);
  }, [asset, interval, lang]);

  return (
    <div className="terminal bg-bg text-fg">
      <TopBar lang={lang} setLang={setLang} />

      <div className="area-watch panel">
        <Watchlist t={t} lang={lang} />
      </div>

      <div className="area-chart panel flex flex-col">
        <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-line px-2 text-[12px] [&>*]:shrink-0">
          {(["candles", "depth"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-2 py-1 ${view === v ? "text-fg" : "text-muted hover:text-fg"}`}
            >
              {v === "candles" ? t.candles : t.depth}
            </button>
          ))}
          <span className="mx-1.5 h-4 w-px bg-line" />
          {view === "candles" && (
            <>
              {INTERVALS.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => useMarket.setState({ interval: i })}
                  className={`px-1.5 py-1 font-mono text-[11.5px] ${interval === i ? "text-accent" : "text-muted hover:text-fg"}`}
                >
                  {i}
                </button>
              ))}
              <span className="mx-1.5 hidden h-4 w-px bg-line sm:block" />
              <div className="flex items-center gap-1">
                {(
                  [
                    ["ema", "EMA"],
                    ["bb", "BB"],
                    ["rsi", "RSI"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={ind[k]}
                    onClick={() => setInd((x) => ({ ...x, [k]: !x[k] }))}
                    className={`border px-1.5 py-0.5 font-mono text-[10.5px] ${ind[k] ? "border-white/25 text-fg" : "border-transparent text-muted hover:text-fg"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="min-h-0 flex-1">{view === "candles" ? <Chart t={t} lang={lang} ind={ind} /> : <DepthChart t={t} lang={lang} />}</div>
      </div>

      <div className="area-book panel">
        <OrderBook t={t} lang={lang} />
      </div>
      <div className="area-trades panel">
        <Trades t={t} lang={lang} />
      </div>
      <div className="area-ticket panel">
        <Ticket t={t} lang={lang} onToast={toast} />
      </div>
      <div className="area-orders panel">
        <Account t={t} lang={lang} />
      </div>

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((x) => (
          <div
            key={x.id}
            className={`animate-toast border px-4 py-2 font-mono text-[12px] shadow-2xl ${
              x.tone === "ok" ? "border-up/40 bg-[#0c1a14] text-up" : "border-down/40 bg-[#1d0d10] text-down"
            }`}
          >
            {x.msg}
          </div>
        ))}
      </div>
    </div>
  );
}

function TopBar({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const t = T[lang];
  const asset = useMarket((s) => s.asset);
  const tk = useMarket((s) => s.tickers[s.asset]);
  const last = useMarket((s) => s.last);
  const dir = useMarket((s) => s.dir);
  const status = useMarket((s) => s.status);
  const pdp = useMarket((s) => s.filters[s.asset]?.priceDp ?? 2);
  const price = last || tk?.last || 0;
  const up = (tk?.change ?? 0) >= 0;

  return (
    <header className="area-top flex items-center gap-x-4 overflow-hidden border-b border-line bg-panel px-3 sm:gap-x-6 sm:px-4">
      <a href="https://ztormdev.vercel.app" className="flex shrink-0 items-center gap-2" title="Sebastián Soto">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <rect x="3" y="5" width="4" height="9" fill="#2ad38b" />
          <rect x="4.5" y="2" width="1" height="15" fill="#2ad38b" />
          <rect x="11" y="3" width="4" height="7" fill="#ff4d61" />
          <rect x="12.5" y="1" width="1" height="12" fill="#ff4d61" />
        </svg>
        <span className="hidden text-[15px] font-semibold tracking-[-0.03em] sm:inline">vela</span>
      </a>
      <div className="flex shrink-0 items-baseline gap-3">
        <span className="text-[15px] font-semibold">
          {asset}
          <span className="font-normal text-muted">/USDT</span>
        </span>
        <span
          key={price} // remount on every tick to replay the flash
          className={`font-mono text-lg tabular-nums sm:text-xl ${dir < 0 ? "animate-flash-down text-down" : "animate-flash-up text-up"}`}
        >
          {price ? fmt(lang, price, pdp) : "—"}
        </span>
        {tk && <span className={`font-mono text-[11px] tabular-nums lg:hidden ${up ? "text-up" : "text-down"}`}>{fmtPct(lang, tk.change)}</span>}
      </div>
      {tk && (
        <dl className="hidden shrink-0 gap-6 font-mono text-[11px] lg:flex">
          <Stat k={t.change} v={fmtPct(lang, tk.change)} cls={up ? "text-up" : "text-down"} />
          <Stat k={t.high} v={fmt(lang, tk.high, pdp)} />
          <Stat k={t.low} v={fmt(lang, tk.low, pdp)} />
          <Stat k={`${t.volume} (USDT)`} v={fmtCompact(lang, tk.quoteVol)} />
        </dl>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-4">
        <span className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">
          <span className={`size-1.5 rounded-full ${status === "live" ? "animate-pulse bg-up" : status === "connecting" ? "bg-accent" : "bg-down"}`} />
          <span className="hidden sm:inline">{status === "live" ? t.live : status === "connecting" ? t.connecting : t.offline}</span>
        </span>
        <a href={REPO} target="_blank" rel="noopener noreferrer" className="hidden font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted hover:text-fg md:block">
          {t.code} ↗
        </a>
        <div className="flex border border-line font-mono text-[10.5px]">
          {(["es", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={`px-2 py-1 uppercase ${lang === l ? "bg-fg text-bg" : "text-muted hover:text-fg"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function Stat({ k, v, cls = "text-fg" }: { k: string; v: string; cls?: string }) {
  return (
    <div>
      <dt className="text-[10px] text-muted">{k}</dt>
      <dd className={`tabular-nums ${cls}`}>{v}</dd>
    </div>
  );
}
