"use client";

import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CLASSICS } from "@/lib/classics";
import { LEVELS } from "@/lib/engine";
import { localSan, T } from "@/lib/i18n";
import { inBook, loadBook, localName, openingOf } from "@/lib/openings";
import { loadPieces, type Pieces } from "@/lib/pieces";
import { judge, scoreText, SYMBOL, type Judged, type Mark } from "@/lib/review";
import { playSound } from "@/lib/sound";
import { renderSprites, type Sprites } from "@/lib/sprites";
import { fenAt, useGame, type Lang } from "@/lib/store";
import { timeline, type Man } from "@/lib/timeline";
import { Modal, Paste } from "./dialogs";
import { useAnalyst, useOpponent } from "./engines";
import { Flat } from "./flat";
import { Masters } from "./masters";
import Scene, { type Arrow, type BoardProps, type Frame } from "./scene";
import { Setup } from "./setup";
import { Sheet } from "./sheet";

const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/jaque";
const text = (v: string | { es: string; en: string }, lang: Lang) => (typeof v === "string" ? v : v[lang]);
const DESK: Frame = { left: 330, right: 404, top: 0, bottom: 0 };
const PHONE: Frame = { left: 0, right: 0, top: 40, bottom: 0 };

function useWide() {
  const [q] = useState(() => window.matchMedia("(min-width: 1024px)"));
  const [wide, setWide] = useState(q.matches);
  useEffect(() => {
    const f = () => setWide(q.matches);
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, [q]);
  return wide;
}

function sanOf(fen: string, uci: string) {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return uci;
  }
}

/** An engine line as numbered moves: 12.Cf3 Cc6 13.Ab5 */
function sentence(fen: string, pv: string[], n: number, lang: Lang) {
  const g = new Chess(fen);
  const out: string[] = [];
  let num = Number(fen.split(" ")[5]);
  for (const m of pv.slice(0, n)) {
    try {
      const w = g.turn() === "w";
      const r = g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      out.push(`${w ? `${num}.` : out.length ? "" : `${num}…`}${localSan(r.san, lang)}`);
      if (!w) num++;
    } catch {
      break;
    }
  }
  return out.join(" ");
}

export default function Game({ initial }: { initial: { lang: Lang; moves: string | null } }) {
  const s = useGame();
  const { lang, mode, start, moves, ply, evals, classic, human, level, outcome, flipped, thinking, hint, arrows, gauge, sound, set, go } = s;
  const t = T[lang];
  const wide = useWide();
  const [pieces, setPieces] = useState<Pieces | null>(null);
  const [sprites, setSprites] = useState<Sprites | null>(null);
  const [book, setBook] = useState<Record<string, string> | null>(null);
  const [font, setFont] = useState<string | null>(null);
  const [flat, setFlat] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [selected, setSelected] = useState<{ fen: string; square: Square } | null>(null);
  const [promoting, setPromoting] = useState<{ from: Square; to: Square } | null>(null);
  const [running, setRunning] = useState(true); // a classic or a review playing by itself
  const [side, setSide] = useState<Color | "r">("w");
  const [pasting, setPasting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const live = useAnalyst();
  useOpponent();

  useEffect(() => {
    set({ lang: initial.lang });
    const game = useGame.getState();
    if (initial.moves && game.load(initial.moves)) {
      // a shared link opens on the position that was shared
      game.go(Infinity);
      queueMicrotask(() => setRunning(false));
    }
  }, [initial, set]);
  useEffect(() => {
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-besley") || "serif";
    document.fonts.load(`600 40px ${face}`).finally(() => setFont(face));
    loadBook().then(setBook, () => {});
    loadPieces().then((p) => {
      setPieces(p);
      try {
        setSprites(renderSprites(p));
      } catch {
        setNoGl(true);
      }
    });
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const fen = fenAt(s, ply);
  const states = useMemo(() => timeline(start, moves), [start, moves]);
  const chess = useMemo(() => new Chess(fen), [fen]);
  const turn = chess.turn();
  const mine = mode !== "play" || (!outcome && ply === moves.length && turn === human);
  const last = ply > 0 ? moves[ply - 1] : null;
  const opening = useMemo(() => book && openingOf(book, [start, ...moves.slice(0, ply).map((m) => m.after)]), [book, start, moves, ply]);
  const now = live?.fen === fen ? live.info : null;
  const score = now?.lines[0] ?? evals[ply];
  const over = mode === "play" && outcome !== null;

  const judged = useMemo<(Judged | null)[]>(() => {
    if (mode === "play" && !outcome) return [];
    return moves.map((m, i) => {
      const [a, b] = [evals[i], evals[i + 1]];
      return a && b ? judge(m, a, b, !!book && i < 24 && inBook(book, m.after)) : null;
    });
  }, [mode, outcome, moves, evals, book]);
  const verdict = ply > 0 ? judged[ply - 1] : null;

  // sounds follow the board
  const heard = useRef({ ply });
  useEffect(() => {
    const before = heard.current.ply;
    heard.current = { ply };
    if (!sound || ply !== before + 1 || !last) return;
    playSound(last.san.endsWith("#") ? "end" : last.san.endsWith("+") ? "check" : last.captured ? "capture" : "move");
  }, [ply, last, sound]);

  // a game that plays itself
  useEffect(() => {
    if (!running || mode === "play" || !pieces) return;
    const ended = ply >= moves.length;
    if (ended && mode === "review") return;
    const id = setTimeout(
      () => {
        if (!ended) return go(ply + 1);
        const i = CLASSICS.findIndex((c) => c === classic);
        useGame.getState().show(CLASSICS[(i + 1) % CLASSICS.length]);
      },
      ended ? 6500 : ply === 0 ? 2600 : 1700,
    );
    return () => clearTimeout(id);
  }, [running, mode, ply, moves, classic, go, pieces]);

  const picked = selected?.fen === fen && mine ? selected.square : null;
  const targets = useMemo(() => new Map(picked ? chess.moves({ square: picked, verbose: true }).map((m) => [m.to, !!m.captured] as const) : []), [picked, chess]);
  const movable = useCallback((m: Man) => mine && m.color === turn, [mine, turn]);
  const move = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      setSelected(null);
      setRunning(false);
      if (!promotion && chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion)) return setPromoting({ from, to });
      setPromoting(null);
      useGame.getState().play(from, to, promotion);
    },
    [chess],
  );
  const heights = useMemo(() => Object.fromEntries(Object.entries(pieces ?? {}).map(([k, v]) => [k, v.height])) as BoardProps["heights"], [pieces]);
  const lastPair = useMemo<[Square, Square] | null>(() => (last ? [last.from, last.to] : null), [last]);
  const check = useMemo(() => (chess.inCheck() ? chess.findPiece({ type: "k", color: turn })[0] : null), [chess, turn]);
  const board: BoardProps = {
    men: states[ply],
    heights,
    targets,
    selected: picked,
    last: lastPair,
    check,
    movable,
    onSelect: (q) => {
      setSelected(q && { fen, square: q });
      if (q && mode === "show") setRunning(false);
    },
    onMove: move,
  };

  const pointers = useMemo<Arrow[]>(() => {
    if (hint) return [{ ...hint, weight: 1 }];
    if (!arrows || (mode === "play" && !outcome) || !now?.lines.length) return [];
    const sign = turn === "w" ? 1 : -1;
    const top = now.lines[0].cp * sign;
    return now.lines.flatMap((l, i) => {
      const weight = i === 0 ? 1 : 0.55 * (1 - (top - l.cp * sign) / 120);
      return l.pv[0] && weight > 0.1 ? [{ from: l.pv[0].slice(0, 2) as Square, to: l.pv[0].slice(2, 4) as Square, weight }] : [];
    });
  }, [hint, arrows, mode, outcome, now, turn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -999, End: 999 }[e.key];
      if (!step) return;
      e.preventDefault();
      setRunning(false);
      go(ply + step);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ply, go]);

  const say = (m: string) => {
    setNote(m);
    setTimeout(() => setNote(null), 1800);
  };
  const copy = (v: string) => navigator.clipboard.writeText(v).then(() => say(t.copied));
  const names = {
    w: classic ? classic.white : human === "w" ? t.you : human === "b" ? "Stockfish" : "",
    b: classic ? text(classic.black, lang) : human === "b" ? t.you : human === "w" ? "Stockfish" : "",
  };
  const pgn = () => {
    const g = new Chess(start);
    for (const m of moves) g.move(m.san);
    g.setHeader("White", names.w || "?");
    g.setHeader("Black", names.b || "?");
    g.setHeader("Result", outcome?.score ?? classic?.result ?? "*");
    return g.pgn();
  };
  const share = () => `${window.location.origin}/?${new URLSearchParams({ ...(lang === "en" ? { lang } : {}), m: moves.map((m) => m.san).join("_") })}`;
  const begin = () => {
    setRunning(false);
    setSelected(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    s.begin(side === "r" ? (Math.random() < 0.5 ? "w" : "b") : side, level);
  };
  const askHint = () => {
    const best = now?.lines[0]?.pv[0] ?? evals[ply]?.pv[0];
    if (best) set({ hint: { from: best.slice(0, 2) as Square, to: best.slice(2, 4) as Square } });
  };
  const counts = (c: Color) => {
    const list = judged.filter((j, i): j is Judged => !!j && moves[i].color === c);
    return { accuracy: list.length ? list.reduce((a, j) => a + j.accuracy, 0) / list.length : null, n: (m: Mark) => list.filter((j) => j.mark === m).length };
  };
  const tally = { w: counts("w"), b: counts("b") };

  const ready = pieces && font;
  const headline = over ? (outcome.score === "1/2-1/2" ? t.draw : (outcome.score === "1-0") === (human === "w") ? t.won : t.lost) : null;
  const title = ply === 0 ? (classic ? text(classic.name, lang) : t.start0) : opening ? localName(opening.name, lang) : classic ? text(classic.name, lang) : t.start0;
  const button = "border-2 border-ink px-3 py-1.5 text-[14px] font-semibold enabled:hover:bg-ink enabled:hover:text-mustard disabled:opacity-45";
  const link = "hover:underline hover:underline-offset-4";
  const auto = running && mode !== "play";
  const poor = verdict && ["brilliant", "inaccuracy", "mistake", "blunder"].includes(verdict.mark);

  return (
    <main className="relative flex min-h-svh flex-col bg-mustard text-ink lg:h-svh lg:overflow-hidden">
      <div className="relative h-[min(62svh,112vw)] select-none lg:absolute lg:inset-0 lg:h-auto">
        {ready && !flat && !noGl && <Scene board={board} pieces={pieces} arrows={pointers} frame={wide ? DESK : PHONE} flipped={flipped} drifting={mode === "show" && running} font={font} />}
        {(flat || noGl) && (
          <div className="grid h-full place-items-center p-3 pt-14 lg:py-6 lg:pl-[330px] lg:pr-[404px]">
            <div className="w-full max-w-[min(100%,calc(100svh-48px))] max-lg:max-w-[calc(min(62svh,112vw)-68px)]">
              <Flat board={board} sprites={sprites} arrows={pointers} flipped={flipped} t={t} />
              {noGl && <p className="mt-3 text-[14px]">{t.noGl}</p>}
            </div>
          </div>
        )}
        {!ready && !noGl && (
          <p className="absolute inset-0 grid place-items-center font-display text-[20px] font-bold lg:pl-[330px] lg:pr-[404px]" role="status">
            {t.loading}…
          </p>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4 pt-3 lg:right-[404px] lg:px-8 lg:pt-6">
        <h1 className="font-display text-[34px] font-black leading-none tracking-[-0.03em] lg:text-[58px]">Jaque</h1>
        <div className="pointer-events-auto flex items-center gap-1 text-[14px] font-semibold lg:hidden">
          <button type="button" className="px-2 py-2" onClick={() => setFlat((f) => !f)}>
            {flat ? t.view3d : t.view2d}
          </button>
          <button type="button" className="px-2 py-2" onClick={() => set({ lang: lang === "es" ? "en" : "es" })}>
            {lang === "es" ? "EN" : "ES"}
          </button>
        </div>
      </div>

      <aside className="contents lg:absolute lg:bottom-0 lg:left-0 lg:top-[92px] lg:flex lg:w-[322px] lg:flex-col lg:gap-6 lg:overflow-y-auto lg:pb-6 lg:pl-8 lg:pr-4 lg:pt-4">
        <div className="flex flex-col gap-5 px-4 py-5 lg:gap-6 lg:p-0">
          <section className="lg:min-h-[96px]" aria-live="polite">
            {over ? (
              <>
                <p className="font-display text-[34px] font-black leading-[1.02] tracking-[-0.02em]">{headline}</p>
                <p className="mt-1 text-[15px]">{outcome.reason && t.reasons[outcome.reason]}</p>
              </>
            ) : (
              <>
                <p className="font-display text-[25px] font-extrabold leading-[1.08] tracking-[-0.015em]">{title}</p>
                <p className="mt-1.5 text-[15px]">
                  {mode === "play" ? (thinking ? `${t.thinking}…` : t.yourTurn) : classic ? `${ply > 0 ? `${text(classic.name, lang)}, ` : ""}${text(classic.place, lang)} ${classic.year}` : opening?.eco}
                </p>
              </>
            )}
          </section>

          {mode === "play" && !outcome && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} onClick={askHint} disabled={!mine}>
                {t.hint}
              </button>
              <button type="button" className={button} onClick={s.undo} disabled={moves.length < 2}>
                {t.undo}
              </button>
              <button type="button" className={button} onClick={s.resign}>
                {t.resign}
              </button>
            </div>
          )}
          {over && (
            <div className="flex flex-wrap items-stretch gap-2">
              <button
                type="button"
                className="bg-ink px-5 py-2.5 font-display text-[16px] font-bold text-mustard hover:bg-brick hover:text-paper"
                onClick={() => {
                  set({ mode: "review", ply: 0 });
                  setRunning(false);
                }}
              >
                {t.review}
              </button>
              <button type="button" className={button} onClick={begin}>
                {t.rematch}
              </button>
            </div>
          )}

          {(mode === "review" || over) && moves.length > 0 && (
            <table className="w-full text-[14px]">
              <thead>
                <tr className="border-b-2 border-ink text-right">
                  <th className="py-1 text-left font-semibold">{t.accuracy}</th>
                  {(["w", "b"] as const).map((c) => (
                    <th key={c} className="w-[74px] py-1 font-display text-[19px] font-extrabold">
                      {tally[c].accuracy === null ? "…" : `${tally[c].accuracy.toFixed(0)} %`}
                      <span className="block font-sans text-[12px] font-semibold">{c === "w" ? t.white : t.black}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["brilliant", "best", "inaccuracy", "mistake", "blunder"] as const).map((m) => (
                  <tr key={m} className="text-right">
                    <td className="py-0.5 text-left">
                      {t.marks[m]} <b className="font-display">{SYMBOL[m]}</b>
                    </td>
                    <td>{tally.w.n(m)}</td>
                    <td>{tally.b.n(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="order-2 flex flex-col gap-6 px-4 pb-6 pt-4 lg:p-0">
          {mode !== "play" && (
            <>
              <Setup t={t} level={level} side={side} sprites={sprites} onLevel={(v) => set({ level: v })} onSide={setSide} onStart={begin} />
              <Masters
                fen={fen}
                t={t}
                lang={lang}
                onPick={(m) => {
                  const r = new Chess(fen).move(m);
                  move(r.from, r.to, r.promotion);
                }}
              />
            </>
          )}

          <section>
            <h2 className="font-display text-[19px] font-extrabold">{t.classics}</h2>
            <ul className="mt-1.5 border-t-2 border-ink">
              {CLASSICS.map((c) => (
                <li key={c.id} className="border-b border-ink/40">
                  <button
                    type="button"
                    aria-pressed={classic === c}
                    onClick={() => {
                      s.show(c);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                      setRunning(true);
                    }}
                    className={`flex w-full items-baseline justify-between gap-2 px-1.5 py-1.5 text-left text-[14.5px] ${classic === c ? "bg-ink font-semibold text-mustard" : "hover:bg-ink/10"}`}
                  >
                    {text(c.name, lang)}
                    <span className="text-[13px]">{c.year}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </aside>

      <aside className="order-1 flex flex-col px-4 pb-4 lg:absolute lg:inset-y-0 lg:right-0 lg:w-[404px] lg:py-6 lg:pl-3 lg:pr-7">
        <div className="mb-3 flex items-center justify-end gap-x-4 text-[14px] font-semibold max-lg:hidden">
          <button type="button" className={link} onClick={() => setFlat((f) => !f)}>
            {flat ? t.view3d : t.view2d}
          </button>
          {(
            [
              ["arrows", arrows],
              ["gauge", gauge],
              ["sound", sound],
            ] as const
          ).map(([k, on]) => (
            <button key={k} type="button" aria-pressed={on} onClick={() => set({ [k]: !on })} className={on ? link : "line-through decoration-2 opacity-65"}>
              {t[k]}
            </button>
          ))}
          <button type="button" className={link} onClick={() => set({ lang: lang === "es" ? "en" : "es" })} aria-label={lang === "es" ? "English" : "Español"}>
            {lang === "es" ? "EN" : "ES"}
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col shadow-[10px_14px_28px_rgb(70_34_0/0.42),2px_3px_5px_rgb(70_34_0/0.35)]">
          <Sheet
            t={t}
            white={names.w}
            black={names.b}
            event={classic ? text(classic.name, lang) : human ? `${t.casual}, ${t.levels[LEVELS[level].key].toLowerCase()}` : ""}
            date={classic ? String(classic.year) : new Intl.DateTimeFormat(lang === "es" ? "es-CL" : "en-US").format()}
            judged={judged}
          />

          {gauge && (
            <div className="border-t-2 border-ink bg-paper px-4 py-2.5 text-[13px]">
              <p className="flex items-baseline justify-between gap-3">
                <b className="font-display text-[24px] font-black leading-none">{score ? scoreText(score, lang) : "…"}</b>
                {poor && last ? (
                  <span className={`font-semibold ${verdict.mark === "brilliant" ? "text-sea" : "text-brick"}`}>
                    {localSan(last.san, lang)}
                    {SYMBOL[verdict.mark]}
                    {verdict.mark !== "brilliant" && evals[ply - 1]?.pv[0] && ` ${t.bestWas.toLowerCase()} ${localSan(sanOf(last.before, evals[ply - 1]!.pv[0]), lang)}`}
                  </span>
                ) : (
                  <span className="text-ink/70">
                    {t.engine}
                    {now ? `, ${t.depth} ${now.depth}` : ""}
                  </span>
                )}
              </p>
              {(mode !== "play" || over) && (
                <ol className="mt-1.5 space-y-0.5">
                  {[0, 1, 2].map((i) => (
                    <li key={i} className="flex h-[19px] gap-2 whitespace-nowrap">
                      <b className="w-11 shrink-0 text-right font-semibold">{now?.lines[i] ? scoreText(now.lines[i], lang) : ""}</b>
                      <span className="truncate font-display">{now?.lines[i] ? sentence(fen, now.lines[i].pv, 7, lang) : ""}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          <div className="grid h-12 shrink-0 grid-cols-[repeat(5,1fr)_1.9fr] bg-ink text-mustard">
            {(
              [
                [t.first, "M3 2v12M14 2 6 8l8 6z", () => go(0)],
                [t.prev, "M12 2 4 8l8 6z", () => go(ply - 1)],
                [auto ? t.pause : t.playAll, auto ? "M4 2h3v12H4zM9.5 2h3v12h-3z" : "M4 2l9 6-9 6z", null],
                [t.next, "M4 2l8 6-8 6z", () => go(ply + 1)],
                [t.last, "M13 2v12M2 2l8 6-8 6z", () => go(moves.length)],
              ] as const
            ).map(([label, d, act], i) => (
              <button
                key={i}
                type="button"
                aria-label={label}
                title={label}
                disabled={i === 2 && mode === "play"}
                onClick={() => {
                  if (act) {
                    setRunning(false);
                    return act();
                  }
                  if (ply >= moves.length) go(0);
                  setRunning((r) => !r);
                }}
                className="grid place-items-center enabled:hover:bg-brick enabled:hover:text-paper disabled:opacity-40"
              >
                <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
                  <path d={d} />
                </svg>
              </button>
            ))}
            <button type="button" onClick={() => set({ flipped: !flipped })} className="text-[13px] font-semibold leading-tight hover:bg-brick hover:text-paper">
              {t.flip}
            </button>
          </div>
        </div>

        <footer className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px]">
          <span className="flex gap-4 font-semibold">
            <button type="button" className={link} onClick={() => setPasting(true)}>
              {t.import}
            </button>
            <button type="button" className={link} onClick={() => copy(pgn())}>
              {t.copyPgn}
            </button>
            <button type="button" className={link} onClick={() => copy(share())}>
              {t.share}
            </button>
          </span>
          <span className="flex gap-3">
            <a href="https://ztormdev.vercel.app" className={link}>
              Sebastián Soto
            </a>
            <a href={REPO} target="_blank" rel="noopener noreferrer" className={link}>
              {t.code}
            </a>
          </span>
        </footer>
      </aside>

      {note && (
        <p role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 bg-ink px-4 py-2 text-[14px] font-semibold text-mustard">
          {note}
        </p>
      )}
      {promoting && (
        <Modal title={t.promote} onClose={() => setPromoting(null)}>
          <div className="flex">
            {(["q", "r", "b", "n"] as const).map((k) => (
              <button key={k} type="button" autoFocus={k === "q"} aria-label={t.pieces[k]} onClick={() => move(promoting.from, promoting.to, k)} className="hover:bg-mustard">
                {/* eslint-disable-next-line @next/next/no-img-element -- drawn at runtime */}
                {sprites ? <img src={sprites[`${turn}${k}`]} alt="" className="size-20" /> : t.pieces[k]}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {pasting && (
        <Paste
          t={t}
          onClose={() => setPasting(false)}
          onDone={() => {
            setPasting(false);
            setRunning(false);
          }}
        />
      )}
    </main>
  );
}
