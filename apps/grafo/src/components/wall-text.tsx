"use client";

import { useEffect, useState } from "react";
import { words } from "@/lib/i18n";
import { back, hover, open, remove, select, start, useRoom } from "@/lib/store";
import { intro, link } from "@/lib/wiki";

/** The text beside a work in a museum, set for the article that is chosen. */
export function WallText() {
  const lang = useRoom((s) => s.lang);
  const piece = useRoom((s) => s.piece);
  const selected = useRoom((s) => s.selected);
  const opening = useRoom((s) => s.opening);
  const [text, setText] = useState<{ of: string; body: string } | null>(null);
  const w = words[lang];
  const node = selected ? piece?.nodes.get(selected) : undefined;
  const title = node?.title;

  useEffect(() => {
    if (!title) return;
    let live = true;
    intro(lang, title)
      .then((body) => live && setText({ of: title, body }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [title, lang]);

  if (!piece) return null;
  if (!node) return piece.route ? <RouteText /> : null;

  const tied = piece.edges
    .filter((e) => e.from === node.title || e.to === node.title)
    .map((e) => (e.from === node.title ? e.to : e.from))
    .sort((a, b) => (piece.weight.get(b) ?? 0) - (piece.weight.get(a) ?? 0));

  return (
    <article key={node.title} className="settle">
      <h2 className="title" style={{ fontSize: `clamp(24px, ${Math.max(28, 46 - node.title.length * 0.55)}px, 12vw)` }}>
        {node.title}
      </h2>
      {node.about && <p className="mt-2.5 text-[16px] leading-snug font-semibold first-letter:uppercase">{node.about}</p>}
      <p className="mt-3 text-[14.5px] leading-[1.5] line-clamp-[9] max-[899px]:line-clamp-4">{text?.of === node.title ? text.body : ""}</p>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14.5px] font-semibold">
        {!piece.route &&
          (node.opened ? null : (
            <button type="button" className="act" disabled={!!opening} onClick={() => void open(node.title)}>
              {opening === node.title ? w.opening : w.open}
            </button>
          ))}
        {(piece.route || node.title !== piece.root) && (
          <button type="button" className="act" onClick={() => void start(node.title)}>
            {w.start}
          </button>
        )}
        {!piece.route && node.title !== piece.root && (
          <button type="button" className="act" onClick={() => remove(node.title)}>
            {w.remove}
          </button>
        )}
        {piece.route && (
          <button type="button" className="act" onClick={() => select(null)}>
            {w.steps(piece.route.steps.length - 1)}
          </button>
        )}
        <a className="act" href={link(lang, node.title)} target="_blank" rel="noreferrer">
          {w.read}
        </a>
      </div>
      {tied.length > 0 && !piece.route && (
        <p className="mt-4 text-[13px] leading-[1.6] text-soft max-[899px]:hidden">
          {w.tied}{" "}
          {tied.slice(0, 7).map((t, i) => (
            <span key={t}>
              {i > 0 && ", "}
              <button type="button" className="link" onClick={() => select(t)} onPointerEnter={() => hover(t)} onPointerLeave={() => hover(null)}>
                {t}
              </button>
            </span>
          ))}
          .
        </p>
      )}
    </article>
  );
}

function RouteText() {
  const lang = useRoom((s) => s.lang);
  const route = useRoom((s) => s.piece!.route!);
  const nodes = useRoom((s) => s.piece!.nodes);
  const w = words[lang];
  const n = route.steps.length - 1;
  return (
    <article className="settle">
      <h2 className="title text-[34px]">{w.steps(n)}</h2>
      <ol className="mt-4">
        {route.steps.map((t, i) => (
          <li key={t} className="step">
            <button type="button" className="text-left" onClick={() => select(t)} onPointerEnter={() => hover(t)} onPointerLeave={() => hover(null)}>
              <b className="text-[17px] leading-tight font-bold">{t}</b>
              <span className="block text-[13.5px] leading-snug text-soft first-letter:uppercase">{nodes.get(t)?.about}</span>
            </button>
            {!!route.also[i - 1]?.length && (
              <p className="mt-1 text-[13px] leading-snug text-soft max-[899px]:hidden">
                {w.also}{" "}
                {route.also[i - 1].slice(0, 4).map((x, k) => (
                  <span key={x}>
                    {k > 0 && ", "}
                    <button type="button" className="link" onClick={() => select(x)} onPointerEnter={() => hover(x)} onPointerLeave={() => hover(null)}>
                      {x}
                    </button>
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[13.5px] text-soft">{route.exact ? w.shortest : w.mayBe}</p>
      <button type="button" className="act mt-3 text-[14.5px] font-semibold" onClick={back}>
        {w.back}
      </button>
    </article>
  );
}
