import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { siteUrl } from "@/lib/env";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "TripClass · Viajes organizados para grupos", template: "%s · TripClass" },
  description: "Tu grupo. Vuestro viaje. Nuestra búsqueda. Buscador inteligente de ofertas de viajes para grupos: colegios, universidades, asociaciones, clubes, empresas, familias, mayores y cualquier colectivo.",
  applicationName: "TripClass",
  openGraph: { type: "website", locale: "es_ES", siteName: "TripClass" },
};

export const viewport: Viewport = { themeColor: "#0b2545" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={jakarta.variable}>
      <body className="min-h-dvh font-sans">
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow">
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
