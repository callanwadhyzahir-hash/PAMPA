import {
  Bot,
  ChartNoAxesCombined,
  MessageCircle,
  ScanBarcode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

type Feature = { icon: LucideIcon; title: string; text: string; points?: string[] };

const featured: Feature[] = [
  {
    icon: Store,
    title: "Tienda online propia",
    text: "Tu catálogo con link propio, carrito y checkout. Cobrás con tu Mercado Pago y el stock se descuenta solo.",
    points: ["Envíos con Andreani, OCA o reparto propio", "Retiro en el local y envío gratis desde un monto"],
  },
  {
    icon: MessageCircle,
    title: "Asistente de WhatsApp",
    text: "Responde a tus clientes las 24 horas con tu stock y tus precios reales, y les manda el link de compra.",
    points: ["Tomás la conversación cuando hace falta", "Funciona en tu número de WhatsApp Business"],
  },
];

const features: Feature[] = [
  { icon: ScanBarcode, title: "Punto de venta", text: "Escaneá y cobrá. Pagos combinados en efectivo, tarjeta o transferencia." },
  { icon: Warehouse, title: "Stock por depósito", text: "Variantes, transferencias, ajustes y alertas de stock mínimo." },
  { icon: Smartphone, title: "Módulo Apple", text: "Equipos por IMEI, servicio técnico, garantías y plan canje." },
  { icon: ShoppingBag, title: "Mercado Libre", text: "Publicaciones y órdenes de Mercado Libre en el mismo panel." },
  { icon: Bot, title: "PAMPA IA", text: "Preguntale cómo vienen tus ventas o qué productos reponer." },
  { icon: ShieldCheck, title: "Equipo y sucursales", text: "Usuarios con roles y permisos, en una o varias sucursales." },
  { icon: ChartNoAxesCombined, title: "Reportes", text: "Qué se vende, dónde y cuándo, de un vistazo." },
];

function IconBadge({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid size-10 place-items-center rounded-xl border border-circuit-border bg-carbon-veil transition-colors duration-300 group-hover:border-lime-pulse/50">
      <Icon className="size-5 text-lime-pulse" />
    </span>
  );
}

export function Capabilities() {
  return (
    <section id="producto" className="relative scroll-mt-16 overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-24">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Reveal>
              <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Qué incluye</p>
            </Reveal>
            <Reveal delay={0.06}>
              <h2 className="mt-4 max-w-xl text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
                Todo lo que necesitás para vender. Nada que sobre.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.12}>
            <p className="max-w-sm text-body leading-7 text-sage-60">
              Dejá las planillas y las apps sueltas. Lo que vendés en el local, en internet o por WhatsApp queda en un
              mismo stock.
            </p>
          </Reveal>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          {featured.map((feature, index) => (
            <Reveal key={feature.title} delay={index * 0.08} className="h-full">
              <article className="group relative h-full overflow-hidden rounded-3xl border border-circuit-border bg-ground-iron p-7 transition-colors duration-300 hover:border-lime-pulse/40 sm:p-9">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-lime-pulse/10 opacity-60 blur-[80px] transition-opacity duration-500 group-hover:opacity-100"
                />
                <IconBadge icon={feature.icon} />
                <h3 className="mt-6 text-heading-sm font-medium tracking-[-0.01em] text-phosphor-white">{feature.title}</h3>
                <p className="mt-3 max-w-md text-body leading-7 text-sage-60">{feature.text}</p>
                <ul className="mt-6 grid gap-2">
                  {feature.points?.map((point) => (
                    <li key={point} className="flex items-center gap-2.5 text-body-sm text-moss-80">
                      <span className="size-1.5 shrink-0 rounded-full bg-lime-pulse" aria-hidden="true" />
                      {point}
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </div>

        <div className="mt-4 grid gap-px overflow-hidden rounded-3xl border border-circuit-border/60 bg-circuit-border/60 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => (
            <Reveal key={feature.title} delay={(index % 4) * 0.06} className="h-full">
              <article className="group h-full bg-ground-iron p-6 transition-colors duration-300 ease-out hover:bg-carbon-veil">
                <IconBadge icon={feature.icon} />
                <h3 className="mt-5 text-body font-medium text-phosphor-white">{feature.title}</h3>
                <p className="mt-2 text-body-sm leading-6 text-sage-60">{feature.text}</p>
              </article>
            </Reveal>
          ))}
          <Reveal delay={0.18} className="h-full">
            <a
              href="#plan"
              className="flex h-full flex-col justify-between bg-carbon-veil p-6 transition-colors duration-300 hover:bg-lime-pulse/10"
            >
              <p className="text-body font-medium text-phosphor-white">Y te acompañamos en la puesta en marcha.</p>
              <span className="mt-5 text-body-sm font-medium text-lime-pulse">Ver planes →</span>
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
