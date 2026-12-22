import type { Article, Edge, Lang } from "./types";

type Params = Record<string, string | number>;
type Page = {
  title: string;
  missing?: boolean;
  ns: number;
  index?: number;
  thumbnail?: { source: string };
  description?: string;
  pageviews?: Record<string, number | null>;
  extract?: string;
  links?: { ns: number; title: string }[];
  linkshere?: { ns: number; title: string }[];
};
type Reply = { query?: { pages?: Page[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] }; parse?: { title: string; text: string }; continue?: Record<string, string>; error?: { code: string } };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pages = (r: Reply) => r.query?.pages ?? [];
export const link = (lang: Lang, title: string) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

let busy = 0;
const line: (() => void)[] = [];
const seen = new Map<string, Promise<Reply>>();

/** One polite door to the API: three requests at a time, answers kept, and patience when it asks for it. */
function ask(lang: Lang, params: Params): Promise<Reply> {
  const url = `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) })}`;
  const old = seen.get(url);
  if (old) return old;
  const run = (async () => {
    if (busy >= 3) await new Promise<void>((r) => line.push(r));
    busy++;
    try {
      for (let k = 0; ; k++) {
        const r = await fetch(url).catch((e) => {
          if (k >= 2) throw e;
          return null;
        });
        if (r?.ok) {
          const body = (await r.json()) as Reply;
          if (!body.error) return body;
          if (k >= 2 || !/busy|maxlag|ratelimited/.test(body.error.code)) throw new Error(body.error.code);
        } else if (r && r.status !== 429 && r.status < 500) throw new Error(String(r.status));
        else if (k >= 3) throw new Error("busy");
        const after = Number(r?.headers.get("retry-after"));
        await wait(Math.min(8000, after ? after * 1000 : 700 * 2 ** k));
      }
    } finally {
      busy--;
      line.shift()?.();
    }
  })();
  seen.set(url, run);
  run.catch(() => seen.delete(url));
  return run;
}

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

export async function suggest(lang: Lang, text: string): Promise<Article[]> {
  const r = await ask(lang, { action: "query", generator: "prefixsearch", gpssearch: text, gpslimit: 7, prop: "pageimages|description", pithumbsize: 120, redirects: 1 });
  return pages(r)
    .filter((p) => p.ns === 0 && !p.missing)
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map(article);
}

const article = (p: Page): Article => ({
  title: p.title,
  about: p.description ?? "",
  image: p.thumbnail?.source.replace(/\?.*$/, "") ?? null,
  visits: Object.values(p.pageviews ?? {}).reduce<number>((s, v) => s + (v ?? 0), 0),
});

/** Titles with their picture and description. Redirects are followed; `names` tells where each one ended. */
export async function look(lang: Lang, titles: string[]): Promise<{ articles: Article[]; names: Map<string, string> }> {
  const names = new Map<string, string>();
  const articles = new Map<string, Article>();
  await Promise.all(
    chunks([...new Set(titles)], 40).map(async (some) => {
      const r = await ask(lang, { action: "query", titles: some.join("|"), prop: "pageimages|description|pageviews", pithumbsize: 250, pilimit: 50, pvipdays: 5, redirects: 1 });
      const next = new Map([...(r.query?.normalized ?? []), ...(r.query?.redirects ?? [])].map((x) => [x.from, x.to]));
      const good = new Set<string>();
      for (const p of pages(r))
        if (!p.missing && p.ns === 0) {
          articles.set(p.title, article(p));
          good.add(p.title);
        }
      for (const t of some) {
        let to = t;
        for (let k = 0; k < 3 && next.has(to); k++) to = next.get(to)!;
        if (good.has(to)) names.set(t, to);
      }
    }),
  );
  return { articles: [...articles.values()], names };
}

const DULL = /^(ISBN|ISSN|Wayback Machine|Digital object identifier|Doi|OCLC|PMID|Bibcode|S2CID|JSTOR|\d{1,4}( a\. C\.| BC)?|(\d{1,2} de )?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)|Años \d+|Siglo [IVXL]+( a\. C\.)?|Idioma .+|(Latin|Greek|French|Italian|Spanish|German|English) language|.*(desambiguación|disambiguation).*)$/i;

/** Links written in the text, the opening paragraphs or all of it: earlier and repeated ones come first. */
export async function mentions(lang: Lang, title: string, whole = false): Promise<string[]> {
  const r = await ask(lang, { action: "parse", page: title, prop: "text", redirects: 1, disableeditsection: 1, disablelimitreport: 1, disabletoc: 1, ...(whole ? {} : { section: 0 }) });
  const doc = new DOMParser().parseFromString(r.parse?.text ?? "", "text/html");
  const found = new Map<string, number>();
  let i = 0;
  for (const a of doc.querySelectorAll<HTMLAnchorElement>("p a[href^='/wiki/'], li a[href^='/wiki/']")) {
    const path = decodeURIComponent(a.getAttribute("href")!.slice(6).split("#")[0]).replace(/_/g, " ");
    if (/^[^ ]+:[^ ]/.test(path) || DULL.test(path) || a.closest(".infobox, .navbox, .reference, .references, .hatnote, .metadata, table")) continue;
    found.set(path, (found.get(path) ?? 0) + 1 / (1 + i++ * 0.05));
  }
  return [...found].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

/** Which of these articles link to each other. */
export async function ties(lang: Lang, from: string[], to: string[]): Promise<Edge[]> {
  const out: Edge[] = [];
  await Promise.all(
    chunks(from, 40).flatMap((a) =>
      chunks(to, 40).map(async (b) => {
        let more: Record<string, string> = {};
        for (let k = 0; k < 4; k++) {
          const r = await ask(lang, { action: "query", titles: a.join("|"), prop: "links", pltitles: b.join("|"), pllimit: "max", ...more });
          for (const p of pages(r)) for (const l of p.links ?? []) if (l.title !== p.title) out.push({ from: p.title, to: l.title });
          if (!r.continue) break;
          more = r.continue;
        }
      }),
    ),
  );
  return out;
}

export async function intro(lang: Lang, title: string): Promise<string> {
  const r = await ask(lang, { action: "query", titles: title, prop: "extracts", exintro: 1, explaintext: 1, exsentences: 3, redirects: 1 });
  return (pages(r)[0]?.extract ?? "").replace(/\s*\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "").replace(/\s+([,.;:])/g, "$1").trim();
}

async function gather(lang: Lang, title: string, prop: "links" | "linkshere", rounds: number, signal?: AbortSignal) {
  const out: string[] = [];
  let more: Record<string, string> = {};
  let whole = false;
  for (let k = 0; k < rounds; k++) {
    signal?.throwIfAborted();
    const r = await ask(lang, { action: "query", titles: title, prop, redirects: 1, ...(prop === "links" ? { plnamespace: 0, pllimit: "max" } : { lhnamespace: 0, lhlimit: "max", lhshow: "!redirect", lhprop: "title" }), ...more });
    for (const p of pages(r)) out.push(...(p[prop] ?? []).map((l) => l.title));
    if (!r.continue) {
      whole = true;
      break;
    }
    more = r.continue;
  }
  return { titles: [...new Set(out)].filter((t) => !DULL.test(t)), whole };
}
export const linksOf = (lang: Lang, title: string, signal?: AbortSignal) => gather(lang, title, "links", 4, signal);
export const linksTo = (lang: Lang, title: string, signal?: AbortSignal) => gather(lang, title, "linkshere", 8, signal);

/** Names of some articles in another language; empty when one of them is missing there. */
export async function inLanguage(lang: Lang, to: Lang, titles: string[]): Promise<string[]> {
  const r = await ask(lang, { action: "query", titles: titles.join("|"), prop: "langlinks", lllang: to, lllimit: "max" });
  const at = new Map((r.query?.pages as (Page & { langlinks?: { title: string }[] })[] | undefined)?.map((p) => [p.title, p.langlinks?.[0]?.title]));
  const out = titles.map((t) => at.get(t));
  return out.every((t) => t !== undefined) ? (out as string[]) : [];
}
