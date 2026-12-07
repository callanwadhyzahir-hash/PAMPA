import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";

import "./globals.css";
import { ThemeProvider } from "@/components/theme/theme-provider";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-inter",
  display: "swap",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-inter-tight",
  display: "swap",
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
      className={`h-full antialiased ${inter.variable} ${interTight.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
