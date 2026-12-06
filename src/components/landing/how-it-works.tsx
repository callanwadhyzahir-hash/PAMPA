import { Reveal } from "@/components/landing/reveal";

const steps = [
  {
    title: "Creá tu cuenta",
    text: "Registrá tu negocio en minutos. Verificás tu email y activamos tu empresa.",
  },
  {
    title: "Cargá tus productos",
    text: "Productos, variantes, fotos, precios y stock inicial por depósito. Te ayudamos con la carga inicial.",
  },
  {
    title: "Vendé en todos lados",
    text: "En el mostrador, por tu tienda online y en Mercado Libre, con el stock sincronizado en PAMPA.",
  },
];

export function HowItWorks() {
  return (
    <section id="como-empezar" className="border-b border-phosphor-blue-black bg-ground-iron">
      <div className="mx-auto max-w-[1280px] px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <p className="font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">Cómo empezar</p>
        </Reveal>
        <Reveal delay={0.06}>
          <h2 className="mt-4 max-w-xl text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
            En marcha en un día, no en un mes.
          </h2>
        </Reveal>

        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {steps.map((step, index) => (
            <Reveal key={step.title} delay={index * 0.08} className="h-full">
              <li className="relative h-full rounded-2xl border border-circuit-border/60 bg-carbon-veil p-6">
                <span className="font-mono text-heading-sm font-medium text-lime-pulse">0{index + 1}</span>
                <h3 className="mt-4 text-body font-medium text-phosphor-white">{step.title}</h3>
                <p className="mt-2 text-body-sm leading-6 text-sage-60">{step.text}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
