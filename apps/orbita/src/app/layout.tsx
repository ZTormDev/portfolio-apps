import type { Metadata } from "next";
import localFont from "next/font/local";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = localFont({ src: "../fonts/GeneralSans-Variable.woff2", weight: "200 700", variable: "--font-sans-face", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-face", display: "swap" });

export const metadata: Metadata = {
  title: "Órbita — Satélites en tiempo real",
  description: "Rastreador 3D de más de 15.000 satélites con propagación SGP4, órbitas y predicción de pasos sobre tu ciudad.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sans.variable} ${mono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
