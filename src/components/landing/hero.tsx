import { ArrowUpRight, Check } from "lucide-react";

import { MagneticButton } from "@/components/landing/magnetic-button";
import { ProductConsole } from "@/components/landing/product-console";
import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

const highlights = ["Sin instalar nada", "En marcha en 48 horas", "Sin permanencia"];

const integrations = ["Mercado Pago", "Mercado Libre", "WhatsApp", "Andreani", "OCA", "Lector de códigos"];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 h-[520px] w-[1000px] -translate-x-1/2 rounded-full bg-lime-pulse/10 blur-[130px]"
      />
      <div className="relative z-10 mx-auto grid max-w-[1280px] gap-14 px-5 pt-20 pb-16 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:pt-28 lg:pb-20">
        <div>
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-circuit-border bg-carbon-veil/80 px-3 py-1.5 font-mono text-caption font-medium uppercase tracking-[0.14em] text-moss-80">
              <span className="size-1.5 animate-pulse rounded-full bg-lime-pulse" aria-hidden="true" />
              Sistema de gestión para comercios
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <h1 className="mt-6 max-w-xl text-heading-lg leading-[1.02] tracking-[-0.02em] text-phosphor-white sm:text-display sm:leading-[0.98]">
              Tu local, tu tienda online y tu WhatsApp.{" "}
              <span className="bg-gradient-to-r from-lime-pulse to-mint-frost bg-clip-text text-transparent">Un solo sistema.</span>
            </h1>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-6 max-w-[36rem] text-subheading leading-[1.5] text-moss-80">
              Ventas, stock, clientes y tienda online con Mercado Pago y envíos, en un mismo lugar. Y un asistente que
              responde tu WhatsApp con tu stock real.
            </p>
          </Reveal>
          <Reveal delay={0.24}>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <MagneticButton
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-pulse px-6 py-3.5 text-body-sm font-medium text-void-black shadow-[0_0_40px_-8px] shadow-lime-pulse/60 transition-colors duration-300 ease-out hover:bg-mint-frost"
              >
                Crear mi cuenta <ArrowUpRight className="size-4" />
              </MagneticButton>
              <a
                href="#producto"
                className="inline-flex items-center justify-center rounded-full border border-circuit-border px-6 py-3.5 text-body-sm font-medium text-phosphor-white transition-colors duration-300 ease-out hover:border-sage-60 hover:bg-carbon-veil"
              >
                Ver qué incluye
              </a>
            </div>
          </Reveal>
          <Reveal delay={0.32}>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
              {highlights.map((label) => (
                <li key={label} className="flex items-center gap-2 text-body-sm text-sage-60">
                  <Check className="size-4 shrink-0 text-lime-pulse" />
                  {label}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <Reveal delay={0.2}>
          <ProductConsole />
        </Reveal>
      </div>

      <div className="relative z-10 border-t border-phosphor-blue-black/80 bg-ground-iron/60 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-5 py-6 sm:px-8 lg:flex-row lg:items-center lg:gap-10">
          <p className="shrink-0 font-mono text-caption font-medium uppercase tracking-[0.16em] text-sage-40">
            Funciona con
          </p>
          <ul className="flex flex-wrap gap-x-8 gap-y-2">
            {integrations.map((name) => (
              <li key={name} className="text-body-sm font-medium text-sage-60">
                {name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
