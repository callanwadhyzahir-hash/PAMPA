import { ArrowUpRight, Check, MessageCircle } from "lucide-react";

import { MagneticButton } from "@/components/landing/magnetic-button";
import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

const SALES_WHATSAPP = "5493834828143";

function whatsappLink(message: string) {
  return `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

const plans = [
  {
    name: "PAMPA",
    tagline: "El sistema de gestión completo.",
    setup: "Listo en 48 horas",
    items: [
      "Punto de venta y cobros combinados",
      "Stock multidepósito y multisucursal",
      "Tienda online con Mercado Pago y envíos",
      "Módulo Apple: IMEI, servicio técnico y plan canje",
      "Mercado Libre, PAMPA IA y reportes",
      "Usuarios, roles y permisos",
    ],
    message: "Hola, quiero saber el precio del plan PAMPA.",
    highlighted: false,
  },
  {
    name: "PAMPA + Asistente WhatsApp",
    tagline: "Tu WhatsApp atiende y vende con tu stock real.",
    setup: "Listo en 2 a 10 días",
    items: [
      "Todo lo del plan PAMPA",
      "Respuestas automáticas las 24 horas",
      "Contesta con tus precios y stock, y manda el link de compra",
      "Bandeja para tomar la conversación cuando hace falta",
      "En tu número oficial de WhatsApp Business",
    ],
    message: "Hola, quiero saber el precio del plan PAMPA + Asistente de WhatsApp.",
    highlighted: true,
  },
];

const terms = ["Pago mensual, en pesos", "Sin permanencia", "Tus datos son tuyos", "Acompañamiento en la puesta en marcha"];

export function PlanSection() {
  return (
    <section id="plan" className="relative scroll-mt-16 overflow-hidden border-b border-phosphor-blue-black bg-ground-iron">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Planes</p>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="mt-4 text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
              Dos planes. Sin letra chica.
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="mt-5 text-body leading-7 text-sage-60">
              Todas las funciones para todo tu equipo. Escribinos y te pasamos el precio vigente de cada plan.
            </p>
          </Reveal>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl gap-5 lg:grid-cols-2">
          {plans.map((plan, index) => (
            <Reveal key={plan.name} delay={0.16 + index * 0.06} className="h-full">
              <article
                className={
                  plan.highlighted
                    ? "relative flex h-full flex-col rounded-3xl border border-lime-pulse/40 bg-void-black p-7 shadow-[0_0_80px_-30px] shadow-lime-pulse/40 sm:p-9"
                    : "relative flex h-full flex-col rounded-3xl border border-circuit-border bg-void-black p-7 sm:p-9"
                }
              >
                {plan.highlighted && (
                  <span className="absolute -top-3 right-7 rounded-full bg-lime-pulse px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-void-black">
                    Más elegido
                  </span>
                )}
                <p className="flex items-center gap-2 font-display text-subheading font-medium text-phosphor-white">
                  {plan.name}
                  {plan.highlighted && <MessageCircle className="size-5 text-lime-pulse" aria-hidden="true" />}
                </p>
                <p className="mt-1 text-body-sm text-sage-60">{plan.tagline}</p>
                <p className="mt-5 inline-flex w-fit items-center gap-2 rounded-full border border-circuit-border bg-carbon-veil px-3 py-1 font-mono text-caption uppercase tracking-[0.12em] text-moss-80">
                  <span className="size-1.5 rounded-full bg-lime-pulse" aria-hidden="true" />
                  {plan.setup}
                </p>
                <ul className="mt-7 grid flex-1 content-start gap-3">
                  {plan.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-body-sm text-phosphor-white">
                      <Check className="mt-0.5 size-4 shrink-0 text-lime-pulse" />
                      {item}
                    </li>
                  ))}
                </ul>
                <MagneticButton
                  href={whatsappLink(plan.message)}
                  className={
                    plan.highlighted
                      ? "mt-8 inline-flex items-center justify-center gap-2 rounded-full bg-lime-pulse px-6 py-3.5 text-body-sm font-medium text-void-black transition-colors duration-300 ease-out hover:bg-mint-frost"
                      : "mt-8 inline-flex items-center justify-center gap-2 rounded-full border border-circuit-border px-6 py-3.5 text-body-sm font-medium text-phosphor-white transition-colors duration-300 ease-out hover:border-sage-60"
                  }
                >
                  Consultar precio <ArrowUpRight className="size-4" />
                </MagneticButton>
              </article>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.28}>
          <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-x-8 gap-y-3">
            {terms.map((term) => (
              <li key={term} className="border-l-2 border-lime-pulse/60 pl-3 text-body-sm text-sage-60">
                {term}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
