import { ArrowUpRight, Check, MessageCircle } from "lucide-react";

import { MagneticButton } from "@/components/landing/magnetic-button";
import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";
import { LEGAL } from "@/lib/legal";
import { formatArs, PRICING } from "@/lib/pricing";

const erpIncluded = [
  "Punto de venta y cobros combinados",
  "Stock multidepósito y multisucursal",
  "Tienda online con Mercado Pago y envíos",
  "Módulo Apple: IMEI, servicio técnico y plan canje",
  "Integración con Mercado Libre",
  "Asistente PAMPA IA",
  "Usuarios, roles y permisos",
  "Reportes y acompañamiento en la puesta en marcha",
];

const agentIncluded = [
  "Todo PAMPA",
  "Asistente que responde por tu WhatsApp las 24 horas",
  "Contesta con tu stock y tus precios reales, y manda el link de compra",
  "Bandeja para tomar la conversación cuando hace falta una persona",
  `Hasta ${PRICING.agentConversationsIncluded.toLocaleString("es-AR")} conversaciones por mes`,
  "Conexión con tu número oficial de WhatsApp Business",
];

const terms = [
  "Pago mensual por adelantado",
  "Sin permanencia: cancelás cuando quieras",
  "Tus datos son tuyos: exportalos cuando quieras",
  "Precios finales en pesos",
];

function Price({ amount, note }: { amount: number; note: string }) {
  return (
    <p className="mt-5 flex items-baseline gap-2">
      <span className="font-display text-[2.5rem] leading-none font-medium tracking-[-0.03em] text-phosphor-white">
        {formatArs(amount)}
      </span>
      <span className="text-body-sm text-sage-60">{note}</span>
    </p>
  );
}

export function PlanSection() {
  const agentMailto = `mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent(
    "Quiero el Asistente de WhatsApp de PAMPA",
  )}`;

  return (
    <section id="plan" className="relative overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Planes</p>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="mt-4 text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
              Simple y sin letra chica.
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="mt-5 text-body leading-7 text-sage-60">
              Todas las funciones para todo tu equipo. Si querés que tu WhatsApp venda solo, sumá el asistente.
            </p>
          </Reveal>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl gap-5 lg:grid-cols-2">
          <Reveal delay={0.16}>
            <article className="flex h-full flex-col rounded-3xl border border-circuit-border bg-ground-iron p-7 sm:p-9">
              <p className="font-display text-subheading font-medium text-phosphor-white">
                PAMPA<span className="text-lime-pulse">.</span>
              </p>
              <p className="mt-1 text-body-sm text-sage-60">El sistema de gestión completo.</p>
              <Price amount={PRICING.erpMonthly} note="por mes" />
              <ul className="mt-7 grid flex-1 content-start gap-3">
                {erpIncluded.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-body-sm text-phosphor-white">
                    <Check className="mt-0.5 size-4 shrink-0 text-lime-pulse" />
                    {item}
                  </li>
                ))}
              </ul>
              <MagneticButton
                href="/register"
                className="mt-8 inline-flex items-center justify-center gap-2 rounded-full border border-circuit-border px-6 py-3.5 text-body-sm font-medium text-phosphor-white transition-colors duration-300 ease-out hover:border-sage-60"
              >
                Crear mi cuenta <ArrowUpRight className="size-4" />
              </MagneticButton>
            </article>
          </Reveal>

          <Reveal delay={0.22}>
            <article className="relative flex h-full flex-col rounded-3xl border border-lime-pulse/40 bg-ground-iron p-7 shadow-[0_0_80px_-30px] shadow-lime-pulse/40 sm:p-9">
              <span className="absolute -top-3 right-7 rounded-full bg-lime-pulse px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-void-black">
                Premium
              </span>
              <p className="flex items-center gap-2 font-display text-subheading font-medium text-phosphor-white">
                PAMPA + Asistente WhatsApp
                <MessageCircle className="size-5 text-lime-pulse" aria-hidden="true" />
              </p>
              <p className="mt-1 text-body-sm text-sage-60">Tu WhatsApp atiende y vende con tu stock real.</p>
              <Price amount={PRICING.agentPlanMonthly} note="por mes" />
              <p className="mt-2 text-body-sm text-sage-60">
                + {formatArs(PRICING.agentSetup)} de alta, por única vez.
              </p>
              <ul className="mt-7 grid flex-1 content-start gap-3">
                {agentIncluded.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-body-sm text-phosphor-white">
                    <Check className="mt-0.5 size-4 shrink-0 text-lime-pulse" />
                    {item}
                  </li>
                ))}
              </ul>
              <MagneticButton
                href={agentMailto}
                className="mt-8 inline-flex items-center justify-center gap-2 rounded-full bg-lime-pulse px-6 py-3.5 text-body-sm font-medium text-void-black transition-colors duration-300 ease-out hover:bg-mint-frost"
              >
                Quiero el asistente <ArrowUpRight className="size-4" />
              </MagneticButton>
              <p className="mt-3 text-center text-[12px] leading-5 text-sage-60">
                La mensualidad empieza cuando tu número queda funcionando. Los mensajes que inicia tu negocio los
                cobra Meta aparte, en tu cuenta.
              </p>
            </article>
          </Reveal>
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
