"use client";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

const Studio = dynamic(() => import("./studio").then((m) => m.Studio), { ssr: false });

export function App() {
  const params = useSearchParams();
  const [lang] = useState(() => (params.get("lang") === "en" ? ("en" as const) : ("es" as const)));
  return <Studio lang={lang} />;
}
