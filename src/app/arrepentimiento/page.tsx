import { ContactEmail, LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document";
import { LEGAL } from "@/lib/legal";

export const metadata = {
  title: "Botón de arrepentimiento | PAMPA",
  description: "Revocá la contratación de PAMPA dentro de los 10 días.",
};

const SUBJECT = "Botón de arrepentimiento - Revocación de la contratación de PAMPA";
const BODY = [
  "Quiero revocar la contratación del servicio PAMPA.",
  "",
  "Nombre y apellido:",
  "Empresa / razón social:",
  "CUIT:",
  "Correo con el que me registré:",
  "Fecha de contratación:",
].join("\n");

export default function WithdrawalPage() {
  const href = `mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(BODY)}`;

  return (
    <LegalDocument eyebrow="Defensa del consumidor" title="Botón de arrepentimiento">
      <LegalSection title="Revocá tu contratación">
        <p>
          Tenés derecho a revocar la contratación de PAMPA dentro de los 10 días corridos desde que la realizaste, sin
          costo y sin necesidad de explicar el motivo. Te reintegramos lo que hayas abonado por el mismo medio de pago
          (artículo 34 de la Ley 24.240 y Resolución 424/2020).
        </p>
        <a
          href={href}
          className="inline-flex items-center rounded-md bg-lime-pulse px-5 py-3 font-medium text-void-black hover:opacity-90"
        >
          Quiero arrepentirme de mi contratación
        </a>
      </LegalSection>

      <LegalSection title="Cómo sigue">
        <LegalList
          items={[
            "El botón abre un correo prearmado. Completá tus datos y envialo.",
            "Dentro de las 24 horas te respondemos con un código de identificación de tu trámite.",
            "Damos de baja el servicio y gestionamos el reintegro de lo abonado.",
          ]}
        />
        <p>
          Si no podés usar el botón, escribinos directamente a <ContactEmail /> con el asunto “Botón de
          arrepentimiento”.
        </p>
      </LegalSection>

      <LegalSection title="¿Pasaron más de 10 días?">
        <p>
          Podés dar de baja el servicio en cualquier momento, sin permanencia, escribiendo a <ContactEmail />. La baja se
          hace efectiva al terminar el mes ya abonado.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
