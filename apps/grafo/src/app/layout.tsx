import type { Metadata, Viewport } from "next";
import { Libre_Franklin } from "next/font/google";
import "./globals.css";

const franklin = Libre_Franklin({ subsets: ["latin", "latin-ext"], variable: "--font-franklin", display: "swap" });

export const metadata: Metadata = {
  title: "Grafo: Wikipedia colgada del techo",
  description: "Wikipedia como un móvil de alambre y metal pintado: cada artículo cuelga de sus enlaces. Explora un tema o encuentra el camino entre dos ideas.",
  authors: [{ name: "Sebastián Soto", url: "https://ztormdev.vercel.app" }],
};
export const viewport: Viewport = { themeColor: "#e9e8e5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${franklin.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
