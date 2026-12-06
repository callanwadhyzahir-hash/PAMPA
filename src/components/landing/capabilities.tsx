import { Bot, ChartNoAxesCombined, ScanBarcode, ShieldCheck, ShoppingBag, Store, Users, Warehouse } from "lucide-react";

import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

const capabilities = [
  {
    icon: ScanBarcode,
    title: "Punto de venta ágil",
    text: "Buscá o escaneá el producto y cobrá. Pagos totales, parciales o combinados en efectivo, tarjeta o transferencia.",
  },
  {
    icon: Store,
    title: "Tienda online propia",
    text: "Tu catálogo con link propio, fotos, carrito y checkout. El stock se descuenta solo de tu inventario.",
  },
  {
    icon: Warehouse,
    title: "Stock real por depósito",
    text: "Variantes, depósitos, transferencias, ajustes y alertas de stock mínimo en cada sucursal.",
  },
  {
    icon: Users,
    title: "Clientes y cuentas",
    text: "Historial de compras y saldo de cada cliente, siempre a mano.",
  },
  {
    icon: ShoppingBag,
    title: "Mercado Libre",
    text: "Vinculá tus publicaciones y seguí las órdenes de Mercado Libre desde el mismo panel.",
  },
  {
    icon: Bot,
    title: "PAMPA IA",
    text: "Preguntale en lenguaje natural por ventas, stock o productos y pedile que te proponga ajustes.",
  },
  {
    icon: ShieldCheck,
    title: "Equipos y sucursales",
    text: "Empresas, sucursales, usuarios y permisos por rol bajo un mismo panel de control.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Reportes",
    text: "Dashboard y reportes para entender qué se vende, dónde y cuándo.",
  },
];

export function Capabilities() {
  return (
    <section id="producto" className="relative overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-24">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Reveal>
              <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Todo incluido</p>
            </Reveal>
            <Reveal delay={0.06}>
              <h2 className="mt-4 max-w-xl text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
                Un sistema. Toda tu operación.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.12}>
            <p className="max-w-sm text-body leading-7 text-sage-60">
              Dejá de saltar entre planillas, cuadernos y apps sueltas. Todo lo que vendés, en el local o en internet, queda en
              un mismo lugar.
            </p>
          </Reveal>
        </div>

        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-circuit-border/60 bg-circuit-border/60 sm:grid-cols-2 lg:grid-cols-4">
          {capabilities.map(({ icon: Icon, title, text }, index) => (
            <Reveal key={title} delay={(index % 4) * 0.06} className="h-full">
              <article className="group h-full bg-ground-iron p-6 transition-colors duration-300 ease-out hover:bg-carbon-veil">
                <span className="grid size-10 place-items-center rounded-xl border border-circuit-border bg-carbon-veil transition-colors duration-300 group-hover:border-lime-pulse/50">
                  <Icon className="size-5 text-lime-pulse" />
                </span>
                <h3 className="mt-6 text-body font-medium text-phosphor-white">{title}</h3>
                <p className="mt-2 text-body-sm leading-6 text-sage-60">{text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
