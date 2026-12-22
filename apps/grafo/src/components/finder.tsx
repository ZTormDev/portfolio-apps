"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PAIRS, words } from "@/lib/i18n";
import { join, start, stopSearch, useRoom } from "@/lib/store";
import type { Article } from "@/lib/types";
import { suggest } from "@/lib/wiki";

/** Search line, with one field to explore and two to join a pair of articles. */
export function Finder({ route }: { route: boolean }) {
  const lang = useRoom((s) => s.lang);
  const searching = useRoom((s) => s.searching);
  const ends = useRoom((s) => s.piece?.route?.steps);
  const [pair, setPair] = useState(route);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const w = words[lang];
  const go = (a: string, b: string) => a && b && void join(a, b);
  const num = (n: number) => n.toLocaleString(lang);

  return (
    <div className="finder">
      <div role="tablist" className="flex gap-5 text-[15px]">
        {[false, true].map((p) => (
          <button key={String(p)} type="button" role="tab" aria-selected={pair === p} className="tab" onClick={() => setPair(p)}>
            {p ? w.route : w.explore}
          </button>
        ))}
      </div>
      {!pair ? (
        <Field key={`one-${lang}`} label={w.search} hint={w.search} pick={(t) => void start(t)} clears />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(from, to);
          }}
        >
          <Field key={`a-${lang}-${ends?.[0]}`} label={w.from} hint={w.fromHint} first={ends?.[0] ?? from} pick={setFrom} lead={w.from} />
          <Field key={`b-${lang}-${ends?.at(-1)}`} label={w.to} hint={w.toHint} first={ends?.at(-1) ?? to} pick={(t) => (setTo(t), go(from || ends?.[0] || "", t))} lead={w.to} />
          {searching ? (
            <div className="mt-4 text-[14px]" role="status">
              <div className="flex items-baseline justify-between gap-4">
                <span className="tabular-nums">{searching.stage === "read" ? w.reading : w.crossing(num(searching.checked), num(searching.total))}</span>
                <button type="button" className="link" onClick={stopSearch}>
                  {w.stop}
                </button>
              </div>
              <div className="wire mt-2">
                <i style={{ transform: `scaleX(${searching.stage === "read" ? 0.04 : Math.max(0.04, searching.checked / searching.total)})` }} />
              </div>
            </div>
          ) : (
            !ends && (
              <p className="mt-4 text-[14px] leading-relaxed text-soft">
                {w.try}{" "}
                {PAIRS[lang].map(([a, b], i) => (
                  <span key={a}>
                    {i > 0 && ", "}
                    <button type="button" className="link text-ink" onClick={() => go(a, b)}>
                      {a} → {b}
                    </button>
                  </span>
                ))}
              </p>
            )
          )}
        </form>
      )}
    </div>
  );
}

function Field({ label, hint, pick, first = "", lead, clears }: { label: string; hint: string; pick: (title: string) => void; first?: string; lead?: string; clears?: boolean }) {
  const lang = useRoom((s) => s.lang);
  const w = words[lang];
  const id = useId();
  const [text, setText] = useState(first);
  const [found, setFound] = useState<{ q: string; list: Article[] } | null>(null);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const q = text.trim();

  useEffect(() => {
    if (!shown || q.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      suggest(lang, q)
        .then((list) => {
          if (!live) return;
          setFound({ q, list });
          setAt(0);
        })
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(t);
      live = false;
    };
  }, [q, lang, shown]);

  const list = shown && q.length >= 2 && found ? found.list : null;
  const take = (t: string) => {
    setText(clears ? "" : t);
    setShown(false);
    box.current?.blur();
    pick(t);
  };

  return (
    <div className="field">
      {lead && <span className="w-12 shrink-0 text-[14px] text-soft">{lead}</span>}
      <input
        ref={box}
        value={text}
        role="combobox"
        aria-label={label}
        aria-expanded={!!list}
        aria-controls={`${id}-list`}
        aria-activedescendant={list?.length ? `${id}-${at}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        placeholder={hint}
        onChange={(e) => {
          setText(e.target.value);
          setShown(true);
        }}
        onFocus={(e) => e.target.select()}
        onBlur={() => setShown(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setShown(false);
          if (!list?.length) {
            if (e.key === "Enter" && clears && q) take(q);
            return;
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((at + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length);
          }
          if (e.key === "Enter") {
            e.preventDefault();
            take(list[at].title);
          }
        }}
      />
      {list && (
        <ul id={`${id}-list`} role="listbox" className="found">
          {list.length ? (
            list.map((a, i) => (
              <li key={a.title} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => (e.preventDefault(), take(a.title))} onPointerMove={() => setAt(i)}>
                {a.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.image} alt="" width={36} height={36} />
                ) : (
                  <i />
                )}
                <span className="min-w-0">
                  <b>{a.title}</b>
                  <small>{a.about}</small>
                </span>
              </li>
            ))
          ) : (
            <li className="text-soft">{w.nothing}</li>
          )}
        </ul>
      )}
    </div>
  );
}
