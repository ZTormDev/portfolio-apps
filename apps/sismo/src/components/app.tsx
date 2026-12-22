"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

// WebGL map plus live data: browser only.
const Monitor = dynamic(() => import("./monitor"), { ssr: false, loading: () => <div className="h-svh bg-paper" /> });

export function App() {
  const params = useSearchParams();
  // read once: the monitor rewrites the URL as you navigate
  const [initial] = useState(() => ({ lang: params.get("lang") === "en" ? ("en" as const) : ("es" as const), id: params.get("id") }));
  return <Monitor initialLang={initial.lang} initialId={initial.id} />;
}
