"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FIRST, words } from "@/lib/i18n";
import { join, speak, start, useRoom } from "@/lib/store";
import { Finder } from "./finder";
import { Hanging } from "./hanging";
import { Key } from "./key";
import { WallText } from "./wall-text";

const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/grafo";

export function Gallery() {
  const params = useSearchParams();
  const [first] = useState(() => ({ lang: params.get("lang") === "en" ? ("en" as const) : ("es" as const), t: params.get("t"), a: params.get("de"), b: params.get("a") }));
  const lang = useRoom((s) => s.lang);
  const problem = useRoom((s) => s.problem);
  const empty = useRoom((s) => !s.piece);
  const [works] = useState(() => !!document.createElement("canvas").getContext("webgl2"));
  const w = words[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `Grafo: ${w.tagline}`;
  }, [lang, w]);
  useEffect(() => {
    useRoom.setState({ lang: first.lang });
    if (first.a && first.b) void join(first.a, first.b);
    else void start(first.t ?? FIRST[first.lang]);
  }, [first]);

  return (
    <main className="gallery">
      {works ? <Hanging /> : <p className="absolute inset-0 m-auto h-fit max-w-sm text-center text-lg">{w.noGl}</p>}
      <div className="side">
        <header className="flex items-baseline gap-3">
          <h1 className="text-[26px] leading-none font-black tracking-[-0.035em]">Grafo</h1>
          <p className="text-[13px] text-soft max-[899px]:hidden">{w.tagline}</p>
        </header>
        <Finder route={!!first.a} />
        <div className="grow max-[899px]:hidden" />
        <div className="wall">
          {problem && (
            <p role="alert" className="mb-4 max-w-[34ch] text-[15px] leading-snug font-semibold text-red">
              {w[problem]}
            </p>
          )}
          {empty && !problem ? <p className="text-[15px] text-soft">{w.loading}</p> : <WallText />}
        </div>
      </div>
      <Key />
      <button type="button" lang={lang === "es" ? "en" : "es"} className="link absolute top-9 right-10 text-[13px] max-[899px]:top-4 max-[899px]:right-4" onClick={() => void speak(lang === "es" ? "en" : "es")}>
        {w.other}
      </button>
      <footer className="absolute right-10 bottom-8 text-right text-[12px] leading-[1.55] text-soft max-[899px]:hidden">
        <p className="pointer-coarse:hidden">{w.hint}</p>
        <p className="hidden pointer-coarse:block">{w.hintTouch}</p>
        <p>
          {w.source}. {w.by}{" "}
          <a className="link" href="https://ztormdev.vercel.app">
            Sebastián Soto
          </a>
          .{" "}
          <a className="link" href={REPO}>
            {w.code}
          </a>
        </p>
      </footer>
    </main>
  );
}
