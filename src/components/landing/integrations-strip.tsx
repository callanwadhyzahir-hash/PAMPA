const integrations = ["Mercado Pago", "Mercado Libre", "Andreani", "OCA", "Lectores de código de barras", "Transferencia y efectivo"];

export function IntegrationsStrip() {
  return (
    <section aria-label="Integraciones" className="border-b border-phosphor-blue-black bg-ground-iron">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-5 py-8 sm:px-8 lg:flex-row lg:items-center lg:gap-10">
        <p className="shrink-0 font-mono text-caption font-medium uppercase tracking-[0.16em] text-sage-40">
          Funciona con lo que ya usás
        </p>
        <ul className="flex flex-wrap gap-x-8 gap-y-3">
          {integrations.map((name) => (
            <li key={name} className="text-body-sm font-medium text-sage-60">
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
