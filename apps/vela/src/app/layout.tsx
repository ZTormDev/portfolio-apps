import type { Metadata } from "next";
import localFont from "next/font/local";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = localFont({ src: "../fonts/GeneralSans-Variable.woff2", weight: "200 700", variable: "--font-sans-face", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-face", display: "swap" });

export const metadata: Metadata = {
  title: "Vela — Terminal de trading en vivo",
  description: "Terminal de trading de criptomonedas con datos en vivo por WebSocket: velas con indicadores, libro de órdenes, profundidad de mercado y paper trading.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sans.variable} ${mono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
