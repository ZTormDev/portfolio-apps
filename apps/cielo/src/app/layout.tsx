import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-instrument", display: "swap" });

export const metadata: Metadata = {
  title: "Cielo: el tiempo como paisaje",
  description: "El cielo de cualquier ciudad, simulado en tiempo real: sol, luna, estrellas, nubes y montañas en su posición real, con el pronóstico de 10 días.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};

export const viewport: Viewport = { themeColor: "#0b1422" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sans.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
