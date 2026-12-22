import type { Candle } from "./binance";

export type Point = { time: number; value: number };

export function ema(c: Candle[], period: number): Point[] {
  const k = 2 / (period + 1);
  const out: Point[] = [];
  let prev = 0;
  for (let i = 0; i < c.length; i++) {
    if (i < period - 1) {
      prev += c[i].close;
      continue;
    }
    if (i === period - 1) prev = (prev + c[i].close) / period;
    else prev = c[i].close * k + prev * (1 - k);
    out.push({ time: c[i].time, value: prev });
  }
  return out;
}

export function bollinger(c: Candle[], period = 20, mult = 2): { upper: Point[]; lower: Point[]; mid: Point[] } {
  const upper: Point[] = [];
  const lower: Point[] = [];
  const mid: Point[] = [];
  for (let i = period - 1; i < c.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += c[j].close;
    const m = sum / period;
    let v = 0;
    for (let j = i - period + 1; j <= i; j++) v += (c[j].close - m) ** 2;
    const sd = Math.sqrt(v / period);
    mid.push({ time: c[i].time, value: m });
    upper.push({ time: c[i].time, value: m + mult * sd });
    lower.push({ time: c[i].time, value: m - mult * sd });
  }
  return { upper, lower, mid };
}

/** Wilder's RSI. */
export function rsi(c: Candle[], period = 14): Point[] {
  const out: Point[] = [];
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i].close - c[i - 1].close;
    const g = Math.max(d, 0);
    const l = Math.max(-d, 0);
    if (i <= period) {
      gain += g;
      loss += l;
      if (i === period) {
        gain /= period;
        loss /= period;
        out.push({ time: c[i].time, value: loss === 0 ? 100 : 100 - 100 / (1 + gain / loss) });
      }
      continue;
    }
    gain = (gain * (period - 1) + g) / period;
    loss = (loss * (period - 1) + l) / period;
    out.push({ time: c[i].time, value: loss === 0 ? 100 : 100 - 100 / (1 + gain / loss) });
  }
  return out;
}
