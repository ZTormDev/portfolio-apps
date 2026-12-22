import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";
import "./globals.css";

const poster = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-poster", display: "swap" });

export const metadata: Metadata = {
  title: "Deriva: derrapes en la Cuesta Caracoles",
  description: "Un juego de derrapes en la verdadera Cuesta Caracoles, en los Andes de Chile: relieve y camino reales, física propia y un dibujo de afiche de viajes.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};
export const viewport: Viewport = { themeColor: "#43284e", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={poster.variable}>
      <body>{children}</body>
    </html>
  );
}
