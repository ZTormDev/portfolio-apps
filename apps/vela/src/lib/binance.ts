/**
 * Binance public market data (no API key): REST on data-api.binance.vision, WebSockets on data-stream.binance.vision.
 * Both are the read-only market-data mirrors, so they work from the browser with CORS.
 */

const REST = "https://data-api.binance.vision/api/v3";
const WS = "wss://data-stream.binance.vision/stream?streams=";

export const SYMBOLS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT", "LTC", "SUI"] as const;
export type Asset = (typeof SYMBOLS)[number];
export const pair = (a: Asset) => `${a}USDT`;

export const INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type Interval = (typeof INTERVALS)[number];

export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Level = [price: number, qty: number];
export type Trade = { id: number; price: number; qty: number; time: number; sell: boolean };
export type Ticker = { last: number; open: number; high: number; low: number; quoteVol: number; change: number };
export type Filters = { tick: number; step: number; priceDp: number; qtyDp: number };

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${REST}${path}`, { signal });
  if (!res.ok) throw new Error(`Binance ${res.status}`);
  return res.json() as Promise<T>;
}

const decimals = (step: string) => {
  const n = Number(step);
  return n >= 1 ? 0 : Math.max(0, Math.round(-Math.log10(n)));
};

export async function fetchFilters(): Promise<Record<Asset, Filters>> {
  const symbols = encodeURIComponent(JSON.stringify(SYMBOLS.map(pair)));
  const info = await get<{ symbols: { baseAsset: Asset; filters: { filterType: string; tickSize?: string; stepSize?: string }[] }[] }>(
    `/exchangeInfo?symbols=${symbols}`,
  );
  const out = {} as Record<Asset, Filters>;
  for (const s of info.symbols) {
    const tick = s.filters.find((f) => f.filterType === "PRICE_FILTER")?.tickSize ?? "0.01";
    const step = s.filters.find((f) => f.filterType === "LOT_SIZE")?.stepSize ?? "0.0001";
    out[s.baseAsset] = { tick: Number(tick), step: Number(step), priceDp: decimals(tick), qtyDp: decimals(step) };
  }
  return out;
}

type RawKline = [number, string, string, string, string, string, ...unknown[]];
const toCandle = (k: RawKline): Candle => ({
  time: k[0] / 1000,
  open: +k[1],
  high: +k[2],
  low: +k[3],
  close: +k[4],
  volume: +k[5],
});

export async function fetchKlines(a: Asset, interval: Interval, limit = 500, signal?: AbortSignal): Promise<Candle[]> {
  return (await get<RawKline[]>(`/klines?symbol=${pair(a)}&interval=${interval}&limit=${limit}`, signal)).map(toCandle);
}

export async function fetchTickers(): Promise<Record<Asset, Ticker>> {
  const symbols = encodeURIComponent(JSON.stringify(SYMBOLS.map(pair)));
  const rows = await get<{ symbol: string; lastPrice: string; openPrice: string; highPrice: string; lowPrice: string; quoteVolume: string }[]>(
    `/ticker/24hr?symbols=${symbols}`,
  );
  const out = {} as Record<Asset, Ticker>;
  for (const r of rows) {
    const a = r.symbol.replace(/USDT$/, "") as Asset;
    const last = +r.lastPrice;
    const open = +r.openPrice;
    out[a] = { last, open, high: +r.highPrice, low: +r.lowPrice, quoteVol: +r.quoteVolume, change: open ? (last - open) / open : 0 };
  }
  return out;
}

export async function fetchDepth(a: Asset, limit = 500, signal?: AbortSignal): Promise<{ bids: Level[]; asks: Level[] }> {
  const d = await get<{ bids: [string, string][]; asks: [string, string][] }>(`/depth?symbol=${pair(a)}&limit=${limit}`, signal);
  return { bids: d.bids.map(([p, q]) => [+p, +q]), asks: d.asks.map(([p, q]) => [+p, +q]) };
}

export async function fetchTrades(a: Asset, signal?: AbortSignal): Promise<Trade[]> {
  const rows = await get<{ a: number; p: string; q: string; T: number; m: boolean }[]>(`/aggTrades?symbol=${pair(a)}&limit=60`, signal);
  return rows.reverse().map((t) => ({ id: t.a, price: +t.p, qty: +t.q, time: t.T, sell: t.m }));
}

/* ------------------------------ WebSockets ------------------------------ */

export type StreamHandlers = {
  onTrade: (t: Trade) => void;
  onBook: (bids: Level[], asks: Level[]) => void;
  onKline: (c: Candle) => void;
  onStatus: (s: "connecting" | "live" | "offline") => void;
};

/** Symbol-specific streams with automatic reconnection. Returns a close function. */
export function openMarketStream(a: Asset, interval: Interval, h: StreamHandlers): () => void {
  const s = pair(a).toLowerCase();
  const url = `${WS}${s}@aggTrade/${s}@depth20@100ms/${s}@kline_${interval}`;
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout>;

  const connect = () => {
    h.onStatus("connecting");
    ws = new WebSocket(url);
    ws.onopen = () => {
      retry = 0;
      h.onStatus("live");
    };
    ws.onmessage = (e) => {
      const { stream, data } = JSON.parse(e.data);
      if (stream.endsWith("@aggTrade")) h.onTrade({ id: data.a, price: +data.p, qty: +data.q, time: data.T, sell: data.m });
      else if (stream.includes("@depth")) h.onBook(data.bids.map((l: string[]) => [+l[0], +l[1]]), data.asks.map((l: string[]) => [+l[0], +l[1]]));
      else if (stream.includes("@kline")) {
        const k = data.k;
        h.onKline({ time: k.t / 1000, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v });
      }
    };
    ws.onclose = () => {
      if (closed) return;
      h.onStatus("offline");
      timer = setTimeout(connect, Math.min(10_000, 800 * 2 ** retry++));
    };
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    ws?.close();
  };
}

/** 24h mini tickers for every symbol (1 message per second). */
export function openTickerStream(onTickers: (t: Partial<Record<Asset, Ticker>>) => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let timer: ReturnType<typeof setTimeout>;
  const wanted = new Set<string>(SYMBOLS.map(pair));
  const connect = () => {
    ws = new WebSocket(`${WS}!miniTicker@arr`);
    ws.onmessage = (e) => {
      const { data } = JSON.parse(e.data) as { data: { s: string; c: string; o: string; h: string; l: string; q: string }[] };
      const out: Partial<Record<Asset, Ticker>> = {};
      for (const t of data) {
        if (!wanted.has(t.s)) continue;
        const last = +t.c;
        const open = +t.o;
        out[t.s.replace(/USDT$/, "") as Asset] = { last, open, high: +t.h, low: +t.l, quoteVol: +t.q, change: open ? (last - open) / open : 0 };
      }
      onTickers(out);
    };
    ws.onclose = () => {
      if (!closed) timer = setTimeout(connect, 3000);
    };
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    ws?.close();
  };
}
