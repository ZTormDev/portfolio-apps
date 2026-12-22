"use client";

import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { fetchKlines, type Candle } from "@/lib/binance";
import { fmt, fmtCompact } from "@/lib/format";
import type { Copy, Lang } from "@/lib/i18n";
import { bollinger, ema, rsi, type Point } from "@/lib/indicators";
import { useMarket, usePaper } from "@/lib/store";
import { C } from "./theme";

export type Indicators = { ema: boolean; bb: boolean; rsi: boolean };

// lightweight-charts draws UTC; shift timestamps so the axis reads in the visitor's local time
const TZ = typeof window === "undefined" ? 0 : -new Date().getTimezoneOffset() * 60;
const ts = (t: number) => (t + TZ) as UTCTimestamp;
const line = (p: Point[]) => p.map((x) => ({ time: ts(x.time), value: x.value }));

type Series = {
  candles: ISeriesApi<"Candlestick">;
  volume: ISeriesApi<"Histogram">;
  ema20: ISeriesApi<"Line">;
  ema50: ISeriesApi<"Line">;
  bbU: ISeriesApi<"Line">;
  bbL: ISeriesApi<"Line">;
  rsi: ISeriesApi<"Line">;
};

export function Chart({ t, lang, ind }: { t: Copy; lang: Lang; ind: Indicators }) {
  const asset = useMarket((s) => s.asset);
  const interval = useMarket((s) => s.interval);
  const filters = useMarket((s) => s.filters[s.asset]);
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<Series | null>(null);
  const data = useRef<Candle[]>([]);
  const [legend, setLegend] = useState<Candle | null>(null);
  const [latest, setLatest] = useState<Candle | null>(null);
  const [loading, setLoading] = useState(true);
  const dp = filters?.priceDp ?? 2;

  // create the chart once
  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: C.panel },
        textColor: C.muted,
        fontFamily: "var(--font-mono-face), ui-monospace, monospace",
        fontSize: 11,
        panes: { separatorColor: C.line, separatorHoverColor: C.line, enableResize: true },
        attributionLogo: false,
      },
      grid: { vertLines: { color: "rgba(255,255,255,0.035)" }, horzLines: { color: "rgba(255,255,255,0.035)" } },
      rightPriceScale: { borderColor: C.line, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: C.line, timeVisible: true, secondsVisible: false, rightOffset: 6, barSpacing: 8 },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(255,255,255,0.25)", labelBackgroundColor: "#2a2e36", style: LineStyle.Dashed },
        horzLine: { color: "rgba(255,255,255,0.25)", labelBackgroundColor: "#2a2e36", style: LineStyle.Dashed },
      },
    });
    const candles = c.addSeries(CandlestickSeries, {
      upColor: C.up,
      downColor: C.down,
      borderVisible: false,
      wickUpColor: C.up,
      wickDownColor: C.down,
    });
    const volume = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    const mk = (color: string, width: 1 | 2 = 1, pane = 0) =>
      c.addSeries(LineSeries, { color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
    const s: Series = {
      candles,
      volume,
      ema20: mk(C.accent),
      ema50: mk("#7aa7ff"),
      bbU: mk("rgba(200,160,255,0.55)"),
      bbL: mk("rgba(200,160,255,0.55)"),
      rsi: mk("#c8a0ff", 1, 1),
    };
    s.rsi.createPriceLine({ price: 70, color: "rgba(255,255,255,0.18)", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
    s.rsi.createPriceLine({ price: 30, color: "rgba(255,255,255,0.18)", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
    c.subscribeCrosshairMove((p) => {
      if (!p.time) return setLegend(null);
      const shifted = (p.time as number) - TZ;
      setLegend(data.current.find((d) => d.time === shifted) ?? null);
    });
    chart.current = c;
    series.current = s;
    return () => {
      c.remove();
      chart.current = null;
      series.current = null;
    };
  }, []);

  // indicator visibility + RSI pane
  useEffect(() => {
    const s = series.current;
    const c = chart.current;
    if (!s || !c) return;
    s.ema20.applyOptions({ visible: ind.ema });
    s.ema50.applyOptions({ visible: ind.ema });
    s.bbU.applyOptions({ visible: ind.bb });
    s.bbL.applyOptions({ visible: ind.bb });
    s.rsi.applyOptions({ visible: ind.rsi });
    const panes = c.panes();
    if (panes[1]) panes[1].setHeight(ind.rsi ? 96 : 0);
  }, [ind]);

  // price precision per symbol
  useEffect(() => {
    series.current?.candles.applyOptions({ priceFormat: { type: "price", precision: dp, minMove: 10 ** -dp } });
  }, [dp]);

  // load history on symbol / interval change, then follow the live kline stream
  useEffect(() => {
    const ctrl = new AbortController();
    const draw = (full: boolean) => {
      const s = series.current;
      const d = data.current;
      if (!s || !d.length) return;
      const vol = (x: Candle) => ({ time: ts(x.time), value: x.volume, color: x.close >= x.open ? "rgba(42,211,139,0.28)" : "rgba(255,77,97,0.28)" });
      const e20 = ema(d, 20);
      const e50 = ema(d, 50);
      const bb = bollinger(d);
      const r = rsi(d);
      if (full) {
        s.candles.setData(d.map((x) => ({ time: ts(x.time), open: x.open, high: x.high, low: x.low, close: x.close })));
        s.volume.setData(d.map(vol));
        s.ema20.setData(line(e20));
        s.ema50.setData(line(e50));
        s.bbU.setData(line(bb.upper));
        s.bbL.setData(line(bb.lower));
        s.rsi.setData(line(r));
      } else {
        const x = d[d.length - 1];
        s.candles.update({ time: ts(x.time), open: x.open, high: x.high, low: x.low, close: x.close });
        s.volume.update(vol(x));
        for (const [ser, arr] of [
          [s.ema20, e20],
          [s.ema50, e50],
          [s.bbU, bb.upper],
          [s.bbL, bb.lower],
          [s.rsi, r],
        ] as const) {
          const p = arr[arr.length - 1];
          if (p) ser.update({ time: ts(p.time), value: p.value });
        }
      }
    };

    fetchKlines(asset, interval, 500, ctrl.signal)
      .then((d) => {
        data.current = d;
        draw(true);
        setLatest(d[d.length - 1] ?? null);
        chart.current?.timeScale().scrollToRealTime();
        setLoading(false);
      })
      .catch(() => {});

    const unsub = useMarket.subscribe((st, prev) => {
      const k = st.kline;
      if (!k || k === prev.kline || !data.current.length) return;
      const d = data.current;
      const last = d[d.length - 1];
      if (k.time === last.time) d[d.length - 1] = k;
      else if (k.time > last.time) d.push(k);
      else return;
      draw(false);
      setLatest({ ...k });
    });
    return () => {
      ctrl.abort();
      unsub();
      setLoading(true);
    };
  }, [asset, interval]);

  // open limit orders drawn as price lines
  const orders = usePaper((s) => s.orders);
  useEffect(() => {
    const s = series.current;
    if (!s) return;
    const lines: IPriceLine[] = orders
      .filter((o) => o.asset === asset)
      .map((o) =>
        s.candles.createPriceLine({
          price: o.price,
          color: o.side === "buy" ? C.up : C.down,
          lineStyle: LineStyle.Dotted,
          lineWidth: 1,
          axisLabelVisible: true,
          title: `${o.side === "buy" ? t.buy : t.sell} ${o.qty}`,
        }),
      );
    return () => lines.forEach((l) => s.candles.removePriceLine(l));
  }, [orders, asset, t]);

  const shown = legend ?? latest;
  const up = shown ? shown.close >= shown.open : true;

  return (
    <div className="relative h-full min-h-0">
      <div ref={box} className="absolute inset-0" />
      {shown && (
        <div className="pointer-events-none absolute left-3 top-2 z-10 flex flex-wrap gap-x-3 font-mono text-[11px] text-muted">
          {(["open", "high", "low", "close"] as const).map((k) => (
            <span key={k}>
              {k[0].toUpperCase()} <span className={up ? "text-up" : "text-down"}>{fmt(lang, shown[k], dp)}</span>
            </span>
          ))}
          <span>
            V <span className="text-fg">{fmtCompact(lang, shown.volume)}</span>
          </span>
          {ind.ema && (
            <span>
              <span className="text-accent">EMA 20</span> · <span className="text-[#7aa7ff]">EMA 50</span>
            </span>
          )}
          {ind.bb && <span className="text-[#c8a0ff]">BB 20·2</span>}
        </div>
      )}
      {loading && <div className="absolute inset-0 z-10 grid place-items-center bg-panel/60 font-mono text-xs text-muted">···</div>}
    </div>
  );
}
