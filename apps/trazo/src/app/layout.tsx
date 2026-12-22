import type { Metadata, Viewport } from "next";
import { Archivo, Londrina_Solid } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const londrina = Londrina_Solid({ subsets: ["latin"], weight: ["400", "900"], variable: "--font-londrina", display: "swap" });

export const metadata: Metadata = {
  title: "Trazo: letreros pintados a pulso",
  description: "Un editor vectorial con pinceles de rotulista: volutas que crecen al dibujar, luz y sombra en cada trazo, letras con volumen y exportación a SVG y PNG.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};
export const viewport: Viewport = { themeColor: "#ffc20a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${archivo.variable} ${londrina.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
