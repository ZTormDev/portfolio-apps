"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PRESETS, type Place } from "@/lib/weather";

// Everything on screen depends on the GPU and the clock: browser only.
const Sky = dynamic(() => import("./sky"), { ssr: false, loading: () => <div className="h-svh bg-night" /> });

export function App() {
  const params = useSearchParams();
  // read once: the app rewrites the URL as you travel
  const [initial] = useState(() => {
    const lat = Number(params.get("lat"));
    const lon = Number(params.get("lon"));
    const name = params.get("n");
    const valid = name && params.has("lat") && Math.abs(lat) <= 80 && Math.abs(lon) <= 180;
    const place: Place = valid ? { name: name.slice(0, 60), region: (params.get("r") ?? "").slice(0, 80), lat, lon } : PRESETS[0];
    return { place, lang: params.get("lang") === "en" ? ("en" as const) : ("es" as const) };
  });
  return <Sky initialPlace={initial.place} initialLang={initial.lang} />;
}
