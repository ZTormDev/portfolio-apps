"use client";

import { useEffect } from "react";
import { words } from "@/lib/i18n";
import { useLoom } from "@/lib/store";

const REPO = "https://github.com/ZTormDev/portfolio-apps/tree/main/apps/pulso";

/** Sewn-on label, like the one inside a garment. */
export function Tag() {
  const lang = useLoom((s) => s.lang);
  const w = words[lang];
  const to = lang === "es" ? "en" : "es";
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `Pulso: ${w.tag[0].toLowerCase()}${w.tag.slice(1)}`;
  }, [lang, w]);
  const speak = () => {
    useLoom.setState({ lang: to });
    history.replaceState(null, "", `${location.pathname}${to === "en" ? "?lang=en" : ""}${location.hash}`);
  };
  return (
    <header className="tag">
      <h1>Pulso</h1>
      <p>{w.tag}</p>
      <p>
        {w.care}. {w.made}{" "}
        <a href="https://ztormdev.vercel.app">Sebastián Soto</a>. <a href={REPO}>{w.code}</a>.{" "}
        <button type="button" lang={to} onClick={speak}>
          {w.other}
        </button>
      </p>
    </header>
  );
}
