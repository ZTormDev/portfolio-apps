"use client";

import dynamic from "next/dynamic";

const Gallery = dynamic(() => import("./gallery").then((m) => m.Gallery), { ssr: false });
export const App = () => <Gallery />;
