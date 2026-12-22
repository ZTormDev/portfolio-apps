"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { INTERVALS, SYMBOLS, type Asset, type Interval } from "@/lib/binance";

// The terminal is 100 % live data, so it renders only in the browser.
const Terminal = dynamic(() => import("./terminal"), {
  ssr: false,
  loading: () => (
    <div className="grid h-svh place-items-center bg-bg font-mono text-xs uppercase tracking-[0.2em] text-muted">vela</div>
  ),
});

export function App() {
  const p = useSearchParams();
  const s = p.get("s")?.toUpperCase();
  const i = p.get("i");
  return (
    <Terminal
      initialLang={p.get("lang") === "en" ? "en" : "es"}
      initialAsset={SYMBOLS.includes(s as Asset) ? (s as Asset) : undefined}
      initialInterval={INTERVALS.includes(i as Interval) ? (i as Interval) : undefined}
    />
  );
}
