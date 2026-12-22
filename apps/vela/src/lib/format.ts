import type { Lang } from "./i18n";

const cache = new Map<string, Intl.NumberFormat>();
function nf(lang: Lang, min: number, max = min, extra: Intl.NumberFormatOptions = {}) {
  const key = `${lang}|${min}|${max}|${JSON.stringify(extra)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(lang === "es" ? "es-CL" : "en-US", { minimumFractionDigits: min, maximumFractionDigits: max, ...extra });
    cache.set(key, f);
  }
  return f;
}

export const fmt = (lang: Lang, n: number, dp = 2) => nf(lang, dp).format(n);
export const fmtPct = (lang: Lang, n: number, dp = 2) => `${n >= 0 ? "+" : ""}${nf(lang, dp).format(n * 100)}%`;
export const fmtUsd = (lang: Lang, n: number) => `$${nf(lang, 2).format(n)}`;
/** 1.23K / 4.56M / 7.89B */
export const fmtCompact = (lang: Lang, n: number) => nf(lang, 0, 2, { notation: "compact" }).format(n);
export const fmtTime = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour12: false });
