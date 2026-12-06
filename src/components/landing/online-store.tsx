import { Check, CreditCard, Link2, Mail, Package, PackageSearch, ShoppingCart, Truck } from "lucide-react";

import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

const features = [
  { icon: Link2, title: "Tu link para compartir", text: "Pegalo en Instagram, WhatsApp o tu bio y empezá a recibir pedidos." },
  { icon: CreditCard, title: "Cobrá como quieras", text: "Mercado Pago directo a tu cuenta, o transferencia y efectivo con descuento." },
  { icon: Truck, title: "Envíos resueltos", text: "Retiro en el local, reparto propio o envío nacional con cotización de Andreani y OCA." },
  { icon: PackageSearch, title: "Seguimiento del pedido", text: "Tu cliente ve en qué estado está su compra, sin escribirte para preguntar." },
  { icon: Mail, title: "Avisos automáticos", text: "Comprador y vendedor reciben un email con cada pedido y cada pago aprobado." },
];

const products = [
  { name: "Yerba Mate 1kg", price: "$4.850", tone: "from-moss-70/40 to-pine-15" },
  { name: "Mate de calabaza", price: "$12.900", tone: "from-fern-link/40 to-pine-15" },
  { name: "Termo 1L acero", price: "$38.500", tone: "from-lime-pulse/30 to-pine-15" },
  { name: "Bombilla alpaca", price: "$9.200", tone: "from-deep-fern/60 to-pine-15" },
];

export function OnlineStore() {
  return (
    <section id="tienda" className="relative overflow-hidden border-b border-phosphor-blue-black bg-ground-iron">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto grid max-w-[1280px] gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[.95fr_1.05fr] lg:items-center lg:py-24">
        <div>
          <Reveal>
            <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Tienda online</p>
          </Reveal>
          <Reveal delay={0.08}>
            <h2 className="mt-4 text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
              Tu negocio abierto las 24 horas.
            </h2>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-5 max-w-md text-body leading-7 text-sage-60">
              Publicá tus productos con fotos y precios desde PAMPA. Tus clientes compran solos y vos recibís el pedido con el
              stock ya descontado.
            </p>
          </Reveal>
          <ul className="mt-9 grid gap-5">
            {features.map(({ icon: Icon, title, text }, index) => (
              <Reveal key={title} delay={0.2 + index * 0.05}>
                <li className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-circuit-border bg-carbon-veil">
                    <Icon className="size-4 text-lime-pulse" />
                  </span>
                  <div>
                    <p className="text-body-sm font-medium text-phosphor-white">{title}</p>
                    <p className="text-body-sm leading-6 text-sage-60">{text}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ul>
        </div>

        <Reveal delay={0.12}>
          <StorefrontMockup />
        </Reveal>
      </div>
    </section>
  );
}

function StorefrontMockup() {
  return (
    <div className="relative mx-auto w-full max-w-xl" aria-hidden="true">
      <div className="absolute -inset-8 -z-10 rounded-full bg-lime-pulse/10 blur-[90px]" />

      <div className="overflow-hidden rounded-2xl border border-circuit-border bg-void-black shadow-2xl shadow-black/40">
        <div className="flex items-center gap-2 border-b border-circuit-border/60 bg-carbon-veil px-4 py-2.5">
          <span className="size-2 rounded-full bg-circuit-border" />
          <span className="size-2 rounded-full bg-circuit-border" />
          <span className="size-2 rounded-full bg-circuit-border" />
          <span className="ml-3 flex-1 truncate rounded-md bg-ground-iron px-3 py-1 font-mono text-caption text-sage-40">
            pampa-erp.com/c/tu-negocio
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-body-sm font-medium text-phosphor-white">Almacén Río Norte</p>
              <p className="text-caption text-sage-40">Envíos a todo el país</p>
            </div>
            <span className="flex items-center gap-1.5 rounded-full border border-circuit-border px-3 py-1 text-caption text-phosphor-white">
              <ShoppingCart className="size-3.5" /> 2
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {products.map((product) => (
              <div key={product.name} className="overflow-hidden rounded-xl border border-circuit-border/60 bg-ground-iron">
                <div className={`grid aspect-[4/3] place-items-center bg-gradient-to-br ${product.tone}`}>
                  <Package className="size-7 text-phosphor-white/30" strokeWidth={1.25} />
                </div>
                <div className="p-2.5">
                  <p className="truncate text-caption text-sage-60">{product.name}</p>
                  <p className="text-body-sm font-medium text-phosphor-white">{product.price}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute -bottom-6 -left-3 w-56 rounded-xl border border-lime-pulse/40 bg-carbon-veil p-3 shadow-xl shadow-black/40 sm:-left-8">
        <div className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-full bg-lime-pulse text-void-black">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
          <p className="text-body-sm font-medium text-phosphor-white">Pago aprobado</p>
        </div>
        <p className="mt-1.5 text-caption text-sage-40">Pedido #0231 · Mercado Pago · $17.750</p>
      </div>

      <div className="absolute -right-2 -top-5 hidden rounded-xl border border-circuit-border bg-carbon-veil px-3 py-2 shadow-xl shadow-black/40 sm:block">
        <p className="flex items-center gap-2 text-caption text-phosphor-white">
          <Truck className="size-3.5 text-lime-pulse" /> Envío cotizado
        </p>
      </div>
    </div>
  );
}
