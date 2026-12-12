import Image from "next/image";
import { ArrowRight, ArrowUpRight, Boxes, MessageCircle, ShoppingBag, Store, Wrench } from "lucide-react";

import { LEGAL } from "@/lib/legal";

/** PAMPA's own sales line (the WhatsApp sales bot answers here). */
const WHATSAPP_URL = `https://wa.me/5493834828143?text=${encodeURIComponent("Hola, quiero conocer PAMPA")}`;
const DEMO_STORE_URL = "/c/pampa-fix";

const features = [
  { icon: ShoppingBag, title: "Ventas y cobros", text: "En pesos y dólares, con caja diaria.", tint: "bg-[#e9efff] text-[#2448b7]" },
  { icon: Boxes, title: "Stock al día", text: "Ingresos, proveedores y alertas.", tint: "bg-[#ddf6f4] text-[#0f8f86]" },
  { icon: Wrench, title: "Servicio técnico", text: "Órdenes, estados y repuestos.", tint: "bg-[#f1e9ff] text-[#7c3aed]" },
  { icon: Store, title: "Tienda online", text: "Tu catálogo con pago y envío.", tint: "bg-[#fff1dc] text-[#b45309]" },
];

const legalLinks = [
  ["/terminos", "Términos"],
  ["/privacidad", "Privacidad"],
  ["/arrepentimiento", "Botón de arrepentimiento"],
] as const;

function Logo() {
  return (
    <a href="#inicio" className="flex items-center gap-2.5" aria-label="PAMPA, inicio">
      <Image src="/icon.png" alt="" width={32} height={32} className="size-8 rounded-[9px]" priority />
      <span className="text-[17px] font-extrabold tracking-[-0.02em]">PAMPA</span>
    </a>
  );
}

/** Screenshot inside a minimal browser chrome. */
function BrowserFrame({ src, alt, url, priority }: { src: string; alt: string; url: string; priority?: boolean }) {
  return (
    <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgb(23_25_35/6%),0_30px_80px_-20px_rgb(36_56_140/35%)] ring-1 ring-black/5">
      <div className="flex items-center gap-2 border-b border-black/5 bg-[#f6f6f4] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 truncate rounded-full bg-white px-3 py-0.5 font-mono text-[11px] text-[#6b7184] ring-1 ring-black/5">
          {url}
        </span>
      </div>
      <Image src={src} alt={alt} width={2400} height={1500} priority={priority} sizes="(min-width: 1280px) 1180px, 100vw" className="h-auto w-full" />
    </div>
  );
}

export function Landing() {
  return (
    <main id="inicio" className="min-h-screen w-full overflow-x-hidden bg-[#fbfaf8] font-sans text-[#171923]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-black/5 bg-[#fbfaf8]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="flex items-center gap-2 sm:gap-4">
            <a href="/login" className="rounded-full px-3 py-2 text-[13px] font-semibold text-[#4b5165] transition hover:text-[#171923]">
              Ingresar
            </a>
            <a
              href="/register"
              className="rounded-full bg-[#171923] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_8px_20px_-8px_rgb(23_25_35/60%)] transition hover:-translate-y-0.5"
            >
              Crear mi cuenta
            </a>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-40 h-[640px] bg-[radial-gradient(40rem_22rem_at_75%_30%,rgb(49_94_251/18%),transparent_70%),radial-gradient(34rem_20rem_at_15%_60%,rgb(249_115_22/12%),transparent_70%)]"
        />
        <div className="relative mx-auto max-w-[1180px] px-5 pt-16 text-center sm:px-8 sm:pt-24">
          <p className="rise inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2448b7] shadow-[0_1px_2px_rgb(23_25_35/6%)] ring-1 ring-black/5">
            <span className="size-1.5 animate-pulse rounded-full bg-[#16a34a]" aria-hidden />
            Para locales de celulares y accesorios
          </p>
          <h1 className="rise mx-auto mt-6 max-w-3xl text-[40px] font-extrabold leading-[1.02] tracking-[-0.04em] [animation-delay:60ms] sm:text-[64px]">
            Tu local, ordenado en{" "}
            <span className="bg-gradient-to-r from-[#315efb] via-[#7c3aed] to-[#f97316] bg-clip-text text-transparent">un solo lugar.</span>
          </h1>
          <p className="rise mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-[#5b6173] [animation-delay:120ms]">
            Ventas, stock, servicio técnico y tienda online. En pesos y en dólares, desde la compu o el celular.
          </p>
          <div className="rise mt-8 flex flex-wrap items-center justify-center gap-3 [animation-delay:180ms]">
            <a
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-[#171923] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgb(23_25_35/70%)] transition hover:-translate-y-0.5"
            >
              Empezar ahora <ArrowRight className="size-4" aria-hidden />
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold ring-1 ring-black/10 transition hover:-translate-y-0.5"
            >
              <MessageCircle className="size-4 text-[#16a34a]" aria-hidden /> Escribinos por WhatsApp
            </a>
          </div>
        </div>

        <div className="rise relative mx-auto mt-14 max-w-[1180px] px-5 [animation-delay:260ms] sm:px-8">
          <BrowserFrame src="/landing/dashboard.webp" alt="Dashboard de PAMPA con las ventas del mes en dólares" url="pampa-erp.com/dashboard" priority />
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-[1180px] px-5 py-20 sm:px-8">
        <div className="rise-stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text, tint }) => (
            <div
              key={title}
              className="rounded-3xl bg-white p-4 sm:p-6 shadow-[0_1px_2px_rgb(50_64_107/6%),0_8px_24px_rgb(50_64_107/6%)] transition hover:-translate-y-1 hover:shadow-[0_1px_2px_rgb(50_64_107/6%),0_18px_40px_rgb(50_64_107/12%)]"
            >
              <span className={`grid size-11 place-items-center rounded-2xl ${tint}`}>
                <Icon className="size-5" aria-hidden />
              </span>
              <h2 className="mt-5 text-[17px] font-bold tracking-[-0.02em]">{title}</h2>
              <p className="mt-1 text-sm text-[#6b7184]">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Store */}
      <section className="px-3 sm:px-6">
        <div className="hero-card relative isolate mx-auto max-w-[1280px] overflow-hidden rounded-[32px] px-5 py-16 text-white sm:px-12 sm:py-20">
          <div className="hero-lines pointer-events-none absolute inset-0 -z-10" aria-hidden />
          <div className="grid items-center gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">Tienda online incluida</p>
              <h2 className="mt-4 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[46px]">
                Tu catálogo en internet, el mismo día.
              </h2>
              <p className="mt-4 max-w-md text-[16px] leading-relaxed text-white/70">
                Los productos y el stock salen del sistema. Tus clientes compran con Mercado Pago o te escriben por WhatsApp.
              </p>
              <a
                href={DEMO_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#171923] transition hover:-translate-y-0.5"
              >
                Ver tienda de ejemplo <ArrowUpRight className="size-4" aria-hidden />
              </a>
            </div>
            <div className="relative pb-10 sm:pb-0 sm:pr-16">
              <BrowserFrame src="/landing/store-desktop.webp" alt="Tienda online de ejemplo hecha con PAMPA" url="pampa-erp.com/c/pampa-fix" />
              <div className="absolute -bottom-2 right-0 w-[30%] max-w-[190px] overflow-hidden rounded-[26px] border-[5px] border-[#0d0f16] shadow-[0_30px_60px_-20px_rgb(0_0_0/70%)] sm:-bottom-10">
                <Image src="/landing/store-mobile.webp" alt="La tienda vista desde el celular" width={780} height={1688} sizes="190px" className="h-auto w-full" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-[1180px] px-5 py-24 text-center sm:px-8">
        <h2 className="mx-auto max-w-2xl text-[32px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[44px]">
          ¿Lo vemos juntos?
        </h2>
        <p className="mx-auto mt-3 max-w-md text-[16px] text-[#5b6173]">Te mostramos PAMPA con los productos de tu local.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#16a34a] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgb(22_163_74/70%)] transition hover:-translate-y-0.5"
          >
            <MessageCircle className="size-4" aria-hidden /> Hablar por WhatsApp
          </a>
          <a href="/register" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold ring-1 ring-black/10 transition hover:-translate-y-0.5">
            Crear mi cuenta
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-black/5">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-5 py-8 text-[13px] text-[#6b7184] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            © {new Date().getFullYear()} PAMPA{LEGAL.holderName ? ` · ${LEGAL.holderName}` : ""} · Hecho en Argentina
          </p>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            <a href={`mailto:${LEGAL.contactEmail}`} className="hover:text-[#171923]">
              {LEGAL.contactEmail}
            </a>
            {legalLinks.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-[#171923]">
                {label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </main>
  );
}
