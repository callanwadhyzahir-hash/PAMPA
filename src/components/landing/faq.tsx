import { Plus } from "lucide-react";

import { Reveal } from "@/components/landing/reveal";

const questions = [
  {
    q: "¿Tengo que instalar algo?",
    a: "No. PAMPA funciona en el navegador de tu computadora, tablet o celular. Si usás lector de código de barras USB, lo conectás y listo.",
  },
  {
    q: "¿Cómo cobro en la tienda online?",
    a: "Conectás tu propia cuenta de Mercado Pago y el dinero de cada venta va directo a vos. También podés ofrecer transferencia o efectivo, con descuento si querés.",
  },
  {
    q: "¿Cómo funcionan los envíos?",
    a: "Elegís qué ofrecer: retiro en el local, reparto propio, tarifas por provincia o cotización en vivo con Andreani y OCA. Podés definir un monto mínimo para envío gratis.",
  },
  {
    q: "¿Puedo usarlo con varias sucursales y empleados?",
    a: "Sí. Manejás varias sucursales y depósitos, y cada usuario tiene su rol y sus permisos.",
  },
  {
    q: "¿Emite factura electrónica?",
    a: "Hoy PAMPA registra comprobantes internos de venta. La facturación electrónica con ARCA está en desarrollo.",
  },
  {
    q: "¿Hay permanencia mínima?",
    a: "No. Pagás mes a mes y cancelás cuando quieras. Si te vas, tenés 30 días para exportar tus datos.",
  },
];

export function Faq() {
  return (
    <section id="preguntas" className="border-b border-phosphor-blue-black bg-ground-iron">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:py-24">
        <div>
          <Reveal>
            <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Preguntas frecuentes</p>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="mt-4 text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
              Lo que más nos preguntan.
            </h2>
          </Reveal>
        </div>

        <Reveal delay={0.1}>
          <div className="divide-y divide-circuit-border/60 border-y border-circuit-border/60">
            {questions.map(({ q, a }) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-body font-medium text-phosphor-white [&::-webkit-details-marker]:hidden">
                  {q}
                  <Plus className="size-5 shrink-0 text-lime-pulse transition-transform duration-300 group-open:rotate-45" />
                </summary>
                <p className="mt-3 max-w-2xl text-body-sm leading-6 text-sage-60">{a}</p>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
