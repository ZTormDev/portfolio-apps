"use client";

import dynamic from "next/dynamic";

const Game = dynamic(() => import("./game").then((m) => m.Game), { ssr: false });
export const App = () => <Game />;
