import type { Metadata, Viewport } from "next";
import { Barlow, Besley } from "next/font/google";
import "./globals.css";

const display = Besley({ subsets: ["latin", "latin-ext"], variable: "--font-besley" });
const text = Barlow({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "700"], variable: "--font-barlow" });

export const metadata: Metadata = {
  title: "Jaque",
  description: "Ajedrez 3D contra Stockfish en el navegador: evaluación en vivo, aperturas, partidas célebres y revisión de cada jugada.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};
export const viewport: Viewport = { themeColor: "#d8982a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${display.variable} ${text.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
