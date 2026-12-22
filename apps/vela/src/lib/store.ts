import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Asset, Candle, Filters, Interval, Level, Ticker, Trade } from "./binance";

/* ------------------------------- market ------------------------------- */

type Market = {
  asset: Asset;
  interval: Interval;
  filters: Partial<Record<Asset, Filters>>;
  tickers: Partial<Record<Asset, Ticker>>;
  sparks: Partial<Record<Asset, number[]>>;
  bids: Level[];
  asks: Level[];
  trades: Trade[];
  kline: Candle | null;
  last: number;
  dir: 1 | -1 | 0;
  status: "connecting" | "live" | "offline";
  /** Price picked from the order book, consumed by the order ticket. */
  pickedPrice: number | null;
};

export const useMarket = create<Market>(() => ({
  asset: "BTC",
  interval: "15m",
  filters: {},
  tickers: {},
  sparks: {},
  bids: [],
  asks: [],
  trades: [],
  kline: null,
  last: 0,
  dir: 0,
  status: "connecting",
  pickedPrice: null,
}));

/* ---------------------------- paper trading --------------------------- */

export const FEE = 0.001; // 0.1 % per fill, like a regular spot account
export const START_CASH = 10_000;

export type Side = "buy" | "sell";
export type Order = { id: string; asset: Asset; side: Side; price: number; qty: number; time: number };
export type Fill = { id: string; asset: Asset; side: Side; price: number; qty: number; fee: number; time: number; kind: "market" | "limit" };
type Holding = { qty: number; cost: number };

type Paper = {
  cash: number;
  holdings: Partial<Record<Asset, Holding>>;
  orders: Order[];
  fills: Fill[];
  market: (asset: Asset, side: Side, qty: number, price: number) => string | null;
  limit: (asset: Asset, side: Side, qty: number, price: number) => string | null;
  cancel: (id: string) => void;
  match: (asset: Asset, price: number) => Fill[];
  reset: () => void;
};

const uid = () => Math.random().toString(36).slice(2, 10);

/** Cash and coins not locked by open limit orders. */
export function available(s: Pick<Paper, "cash" | "holdings" | "orders">, asset: Asset) {
  let cash = s.cash;
  let qty = s.holdings[asset]?.qty ?? 0;
  for (const o of s.orders) {
    if (o.side === "buy") cash -= o.price * o.qty * (1 + FEE);
    else if (o.asset === asset) qty -= o.qty;
  }
  return { cash: Math.max(0, cash), qty: Math.max(0, qty) };
}

function applyFill(s: Paper, f: Fill): Pick<Paper, "cash" | "holdings" | "fills"> {
  const h = s.holdings[f.asset] ?? { qty: 0, cost: 0 };
  const notional = f.price * f.qty;
  const holdings = { ...s.holdings };
  let cash = s.cash;
  if (f.side === "buy") {
    cash -= notional + f.fee;
    holdings[f.asset] = { qty: h.qty + f.qty, cost: h.cost + notional + f.fee };
  } else {
    cash += notional - f.fee;
    const left = h.qty - f.qty;
    holdings[f.asset] = left > 1e-12 ? { qty: left, cost: h.cost * (left / h.qty) } : undefined;
    if (!holdings[f.asset]) delete holdings[f.asset];
  }
  return { cash, holdings, fills: [f, ...s.fills].slice(0, 200) };
}

export const usePaper = create<Paper>()(
  persist(
    (set, get) => ({
      cash: START_CASH,
      holdings: {},
      orders: [],
      fills: [],
      market: (asset, side, qty, price) => {
        const s = get();
        const av = available(s, asset);
        if (!(qty > 0) || !(price > 0)) return "invalid";
        if (side === "buy" && price * qty * (1 + FEE) > av.cash + 1e-9) return "funds";
        if (side === "sell" && qty > av.qty + 1e-12) return "funds";
        set(applyFill(s, { id: uid(), asset, side, price, qty, fee: price * qty * FEE, time: Date.now(), kind: "market" }));
        return null;
      },
      limit: (asset, side, qty, price) => {
        const s = get();
        const av = available(s, asset);
        if (!(qty > 0) || !(price > 0)) return "invalid";
        if (side === "buy" && price * qty * (1 + FEE) > av.cash + 1e-9) return "funds";
        if (side === "sell" && qty > av.qty + 1e-12) return "funds";
        set({ orders: [{ id: uid(), asset, side, price, qty, time: Date.now() }, ...s.orders] });
        return null;
      },
      cancel: (id) => set((s) => ({ orders: s.orders.filter((o) => o.id !== id) })),
      /** Fills resting limit orders crossed by a trade at `price`. */
      match: (asset, price) => {
        const s = get();
        const hit = s.orders.filter((o) => o.asset === asset && (o.side === "buy" ? price <= o.price : price >= o.price));
        if (!hit.length) return [];
        let next: Paper = { ...s, orders: s.orders.filter((o) => !hit.includes(o)) };
        const fills: Fill[] = [];
        for (const o of hit) {
          const f: Fill = { id: uid(), asset, side: o.side, price: o.price, qty: o.qty, fee: o.price * o.qty * FEE, time: Date.now(), kind: "limit" };
          next = { ...next, ...applyFill(next, f) };
          fills.push(f);
        }
        set({ cash: next.cash, holdings: next.holdings, orders: next.orders, fills: next.fills });
        return fills;
      },
      reset: () => set({ cash: START_CASH, holdings: {}, orders: [], fills: [] }),
    }),
    {
      name: "vela-paper-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ cash: s.cash, holdings: s.holdings, orders: s.orders, fills: s.fills }),
      skipHydration: true,
    },
  ),
);
