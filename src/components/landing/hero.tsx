import { ArrowUpRight, Bot, CreditCard, Store, Truck } from "lucide-react";

import { MagneticButton } from "@/components/landing/magnetic-button";
import { ProductConsole } from "@/components/landing/product-console";
import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

const highlights = [
  { icon: Store, label: "Tienda online propia" },
  { icon: CreditCard, label: "Cobros con Mercado Pago" },
  { icon: Truck, label: "Envíos a todo el país" },
  { icon: Bot, label: "Asistente PAMPA IA" },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-lime-pulse/10 blur-[120px]"
      />
      <div className="relative z-10 mx-auto grid max-w-[1280px] gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:py-28">
        <div>
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-circuit-border bg-carbon-veil/80 px-3 py-1.5 font-mono text-caption font-medium uppercase tracking-[0.14em] text-moss-80">
              <span className="size-1.5 rounded-full bg-lime-pulse" aria-hidden="true" />
              Nuevo · Tu tienda online con checkout
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <h1 className="mt-6 max-w-xl text-heading-lg leading-[1.02] tracking-[-0.02em] text-phosphor-white sm:text-display sm:leading-[0.98]">
              Vendé en el local
              <br />y <span className="text-lime-pulse">online</span>.
              <br />
              Con un solo sistema.
            </h1>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-6 max-w-[38rem] text-subheading leading-[1.5] text-moss-80">
              PAMPA une tu punto de venta, tu stock, tus clientes y tu tienda online. Cobrás con Mercado Pago, despachás a todo
              el país y le preguntás a la IA cómo viene tu negocio.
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
                href="#tienda"
                className="inline-flex items-center justify-center rounded-full border border-circuit-border px-6 py-3.5 text-body-sm font-medium text-phosphor-white transition-colors duration-300 ease-out hover:border-sage-60 hover:bg-carbon-veil"
              >
                Ver cómo funciona
              </a>
            </div>
          </Reveal>
          <Reveal delay={0.32}>
            <ul className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-3">
              {highlights.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2.5 text-body-sm text-sage-60">
                  <Icon className="size-4 shrink-0 text-lime-pulse" />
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
    </section>
  );
}
