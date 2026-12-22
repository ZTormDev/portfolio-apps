import type { Metadata } from "next";
import localFont from "next/font/local";
import { Mona_Sans } from "next/font/google";
import "./globals.css";

const mona = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-mona", display: "swap" });
// the lettering cut by engraving machines on lenses and camera bodies
const routed = localFont({ src: "../fonts/routed-gothic.ttf", variable: "--font-routed", display: "swap" });

export const metadata: Metadata = {
  title: "Revelado",
  description: "Editor de fotos en la GPU con alma de cuarto oscuro: películas, zonas, tapar y quemar, y tiras de prueba. Las fotos nunca salen de tu equipo.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${mona.variable} ${routed.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
