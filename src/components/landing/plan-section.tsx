import { ArrowUpRight, Check } from "lucide-react";

import { MagneticButton } from "@/components/landing/magnetic-button";
import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";
import { LEGAL } from "@/lib/legal";

const included = [
  "Punto de venta y cobros combinados",
  "Stock multidepósito y multisucursal",
  "Tienda online con Mercado Pago y envíos",
  "Integración con Mercado Libre",
  "Asistente PAMPA IA",
  "Usuarios, roles y permisos",
  "Reportes y dashboard",
  "Acompañamiento en la puesta en marcha",
];

const terms = ["Un único plan, todo incluido", "Pago mensual por adelantado", "Sin permanencia: cancelás cuando quieras", "Tus datos son tuyos: exportalos cuando quieras"];

export function PlanSection() {
  const mailto = `mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent("Quiero conocer PAMPA")}`;

  return (
    <section id="plan" className="relative overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Plan</p>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="mt-4 text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
              Simple y sin letra chica.
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="mt-5 text-body leading-7 text-sage-60">
              Todas las funciones, para todo tu equipo, en una sola suscripción mensual.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.16}>
          <div className="mx-auto mt-12 grid max-w-4xl overflow-hidden rounded-3xl border border-lime-pulse/30 bg-ground-iron shadow-[0_0_80px_-30px] shadow-lime-pulse/40 md:grid-cols-[1.2fr_1fr]">
            <div className="p-8 sm:p-10">
              <p className="font-display text-subheading font-medium text-phosphor-white">
                PAMPA<span className="text-lime-pulse">.</span> Completo
              </p>
              <p className="mt-2 text-body-sm text-sage-60">Lo que incluye:</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                {included.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-body-sm text-phosphor-white">
                    <Check className="mt-0.5 size-4 shrink-0 text-lime-pulse" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col justify-between gap-8 border-t border-circuit-border/60 bg-carbon-veil p-8 sm:p-10 md:border-l md:border-t-0">
              <ul className="grid gap-3">
                {terms.map((term) => (
                  <li key={term} className="border-l-2 border-lime-pulse/60 pl-3 text-body-sm text-sage-60">
                    {term}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-3">
                <MagneticButton
                  href="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-pulse px-6 py-3.5 text-body-sm font-medium text-void-black transition-colors duration-300 ease-out hover:bg-mint-frost"
                >
                  Crear mi cuenta <ArrowUpRight className="size-4" />
                </MagneticButton>
                <a
                  href={mailto}
                  className="inline-flex items-center justify-center rounded-full border border-circuit-border px-6 py-3.5 text-body-sm font-medium text-phosphor-white transition-colors duration-300 ease-out hover:border-sage-60"
                >
                  Consultar precio
                </a>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
