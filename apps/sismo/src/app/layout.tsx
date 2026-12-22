import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  title: "Sismo: monitor sísmico global",
  description: "Los sismos de los últimos 30 días en un globo 3D, con repetición en el tiempo y análisis estadístico. Datos en vivo del USGS.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};

export const viewport: Viewport = { themeColor: "#e6ebe8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${archivo.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
