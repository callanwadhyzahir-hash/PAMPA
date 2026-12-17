import type { Metadata } from "next";
import { Bricolage_Grotesque, JetBrains_Mono, Manrope } from "next/font/google";

import "./globals.css";
import { ThemeProvider } from "@/components/theme/theme-provider";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

// Headline face of the public stores (/c/[slug]).
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-store",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://pampa-erp.com"),
  title: {
    default: "PAMPA — Gestión comercial para tu negocio",
    template: "%s · PAMPA",
  },
  description:
    "PAMPA une punto de venta, stock, clientes y tienda online con Mercado Pago y envíos a todo el país. Con asistente de IA e integración con Mercado Libre.",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    // Meta Business portfolio "PAMPA" domain ownership.
    other: { "facebook-domain-verification": "tg1e6yrfgr6v9q1b9g8hno04gzdoez" },
  },
  openGraph: {
    type: "website",
    locale: "es_AR",
    url: "/",
    siteName: "PAMPA",
    title: "PAMPA — Gestión comercial para tu negocio",
    description:
      "Vendé en el local y online con un solo sistema: punto de venta, stock, tienda online con Mercado Pago, envíos y PAMPA IA.",
  },
  twitter: {
    card: "summary_large_image",
    title: "PAMPA — Gestión comercial para tu negocio",
    description:
      "Vendé en el local y online con un solo sistema: punto de venta, stock, tienda online con Mercado Pago, envíos y PAMPA IA.",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es"
      className={`h-full antialiased ${manrope.variable} ${jetbrainsMono.variable} ${bricolage.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
