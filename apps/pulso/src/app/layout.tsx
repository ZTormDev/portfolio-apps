import type { Metadata, Viewport } from "next";
import { Handjet, Sofia_Sans } from "next/font/google";
import "./globals.css";

const sofia = Sofia_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-sofia", display: "swap" });
const handjet = Handjet({ subsets: ["latin"], variable: "--font-handjet", display: "swap" });

export const metadata: Metadata = {
  title: "Pulso: la caja de ritmos que teje",
  description: "Una caja de ritmos que teje lo que suena: cada compás es una pasada de lanzadera y la tela guarda la canción.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};
export const viewport: Viewport = { themeColor: "#8f0f27" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sofia.variable} ${handjet.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
