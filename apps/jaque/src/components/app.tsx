"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

// The board needs the GPU, the engine and the clock: browser only.
const Game = dynamic(() => import("./game"), { ssr: false, loading: () => <div className="h-svh bg-mustard" /> });

export function App() {
  const params = useSearchParams();
  const [initial] = useState(() => ({ lang: params.get("lang") === "en" ? ("en" as const) : ("es" as const), moves: params.get("m") }));
  return <Game initial={initial} />;
}
