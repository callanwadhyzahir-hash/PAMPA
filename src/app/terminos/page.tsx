import Link from "next/link";

import { ContactEmail, LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document";
import { LEGAL, legalHolder } from "@/lib/legal";

export const metadata = {
  title: "Términos y Condiciones | PAMPA",
  description: "Términos y Condiciones de uso del servicio PAMPA.",
};

const linkClass = "text-lime-pulse underline underline-offset-4";

export default function TermsPage() {
  return (
    <LegalDocument eyebrow="Legal" title="Términos y Condiciones">
      <LegalSection title="1. Partes y aceptación">
        <p>
          Estos Términos y Condiciones regulan el uso de PAMPA, un sistema de gestión comercial en línea disponible en
          pampa-erp.com, prestado por {legalHolder()} (en adelante, “PAMPA”), a la persona o empresa que lo contrata
          (el “Cliente”) y a los usuarios que el Cliente habilite.
        </p>
        <p>
          Al crear una cuenta, el Cliente declara haber leído y aceptado estos Términos y la{" "}
          <Link href="/privacidad" className={linkClass}>Política de privacidad</Link>. Si actúa en nombre de una
          empresa, declara tener facultades para obligarla.
        </p>
      </LegalSection>

      <LegalSection title="2. El servicio">
        <p>
          PAMPA permite gestionar productos, stock, clientes, ventas, cobros, comprobantes internos, un catálogo online
          con pedidos y un asistente de inteligencia artificial (PAMPA IA), entre otras funciones. Las funciones pueden
          mejorarse, cambiar o agregarse con el tiempo. El servicio incluye soporte personalizado por los canales
          informados al Cliente.
        </p>
        <p>
          Como servicio adicional, el Cliente puede contratar el Asistente de WhatsApp, que responde a sus clientes
          desde el número de WhatsApp del Cliente (punto 12).
        </p>
      </LegalSection>

      <LegalSection title="3. Cuenta y usuarios">
        <LegalList
          items={[
            "El Cliente debe brindar datos verdaderos y mantenerlos actualizados.",
            "El Cliente es responsable de las credenciales de acceso de sus usuarios y de toda actividad realizada desde su cuenta. Debe avisar de inmediato ante cualquier uso no autorizado.",
            "PAMPA puede verificar los datos y activar la cuenta antes de habilitar el uso.",
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Precio y forma de pago">
        <LegalList
          items={[
            "El servicio se contrata como suscripción mensual. El precio de cada plan es final, en pesos, y se informa al Cliente al momento de contratar.",
            "Si PAMPA acuerda por escrito con el Cliente un precio distinto (por ejemplo, una bonificación), rige ese precio por el plazo acordado.",
            "La suscripción se abona por mes adelantado, al inicio de cada período mensual, por los medios de pago que PAMPA informe.",
            "No hay permanencia mínima: el Cliente puede dar de baja el servicio cuando quiera (punto 7).",
            "PAMPA se presta sobre servicios de terceros (infraestructura en la nube, inteligencia artificial, mensajería y otros proveedores), muchos de ellos con costos en moneda extranjera. Cuando esos costos aumentan, los precios pueden actualizarse para poder seguir sosteniendo el servicio con la misma calidad.",
            "Cualquier cambio de precio se avisa al Cliente por correo electrónico con al menos 30 días de anticipación. Si el Cliente no está de acuerdo, puede dar de baja el servicio antes de que el nuevo precio entre en vigencia.",
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Falta de pago">
        <p>
          Si la suscripción no se abona dentro de los 10 días corridos posteriores al inicio del período, PAMPA puede
          suspender el acceso a la cuenta, previo aviso por correo electrónico. Los datos no se pierden durante la
          suspensión y el acceso se restablece al regularizar el pago. Si la deuda supera los 60 días, PAMPA puede
          considerar el servicio dado de baja y aplicar lo previsto en el punto 8.
        </p>
      </LegalSection>

      <LegalSection title="6. Derecho de arrepentimiento">
        <p>
          El Cliente puede revocar la contratación dentro de los 10 días corridos desde que la realizó, sin costo ni
          necesidad de justificar su decisión, con reintegro de lo abonado, conforme el artículo 34 de la Ley 24.240 y
          la Resolución 424/2020. Puede hacerlo desde el{" "}
          <Link href="/arrepentimiento" className={linkClass}>Botón de arrepentimiento</Link>.
        </p>
      </LegalSection>

      <LegalSection title="7. Baja del servicio">
        <p>
          El Cliente puede solicitar la baja en cualquier momento escribiendo a <ContactEmail /> o por el canal de
          soporte habitual. La baja se hace efectiva al terminar el período mensual ya abonado; no se reintegran
          períodos parciales, salvo lo previsto en el punto 6.
        </p>
      </LegalSection>

      <LegalSection title="8. Datos del Cliente y exportación">
        <LegalList
          items={[
            "La información que el Cliente carga en PAMPA (productos, clientes, ventas, stock, etc.) es del Cliente. PAMPA la usa solo para prestar el servicio, según la Política de privacidad.",
            "Después de la baja, el Cliente cuenta con 30 días corridos para solicitar una copia de su información. Pasado ese plazo, PAMPA elimina los datos, salvo los que deba conservar por obligación legal. Las copias de seguridad se eliminan en su ciclo normal de rotación.",
            "PAMPA realiza copias de seguridad periódicas, pero se recomienda al Cliente conservar su propia copia de la información importante.",
          ]}
        />
      </LegalSection>

      <LegalSection title="9. Catálogo online, pedidos, cobros y envíos">
        <LegalList
          items={[
            "Las ventas que el Cliente realiza a través de su catálogo online son operaciones entre el Cliente (vendedor) y su comprador. PAMPA solo provee la herramienta tecnológica y no es parte de esas operaciones.",
            "El Cliente es el único responsable de sus productos, descripciones, imágenes, precios, stock, entregas, garantías, cambios, devoluciones y del cumplimiento de la normativa de defensa del consumidor frente a sus compradores, incluido su propio botón de arrepentimiento cuando corresponda.",
            "Los cobros online se procesan con Mercado Pago, en la cuenta del Cliente y bajo los términos de Mercado Pago. PAMPA no recibe, retiene ni administra ese dinero, y no interviene en contracargos, reclamos ni disputas de pago.",
            "Las cotizaciones y envíos se gestionan con Envia.com u otros transportistas que el Cliente configure; sus costos, plazos y responsabilidades corresponden al transportista y al Cliente.",
          ]}
        />
      </LegalSection>

      <LegalSection title="10. Comprobantes y obligaciones fiscales">
        <p>
          Los comprobantes que emite PAMPA mientras no esté habilitada la facturación electrónica son comprobantes
          internos y no son válidos como factura. El Cliente es responsable de cumplir sus obligaciones fiscales ante
          ARCA y demás organismos. PAMPA no brinda asesoramiento contable, impositivo ni legal.
        </p>
      </LegalSection>

      <LegalSection title="11. PAMPA IA">
        <p>
          PAMPA IA utiliza modelos de inteligencia artificial de terceros (actualmente OpenAI) para responder consultas
          sobre la información del Cliente. Las respuestas pueden contener errores y deben verificarse antes de tomar
          decisiones. El uso puede estar sujeto a límites razonables. Se recomienda no ingresar datos sensibles que no
          sean necesarios para la consulta.
        </p>
      </LegalSection>

      <LegalSection title="12. Asistente de WhatsApp">
        <LegalList
          items={[
            "El Asistente de WhatsApp se contrata solo junto con el plan PAMPA. Responde con inteligencia artificial los mensajes que los clientes del Cliente envían a su número, usando la información que el Cliente carga en PAMPA (catálogo publicado, precios, disponibilidad y los textos de conocimiento acordados).",
            "El número, la cuenta de WhatsApp Business y la app de Meta son del Cliente y quedan a su nombre. El Cliente debe aceptar y cumplir las condiciones y políticas de Meta y WhatsApp (incluida la prohibición de enviar mensajes no solicitados) y verificar su negocio ante Meta. PAMPA no responde por bloqueos, límites, suspensiones ni rechazos de verificación decididos por Meta.",
            "El cargo de alta, si corresponde, cubre la configuración y puesta en marcha. La mensualidad del plan con asistente empieza a correr el día en que el número queda funcionando; hasta entonces rige el precio del plan PAMPA.",
            `El plan incluye hasta 1.000 conversaciones por mes. Si se superan, el asistente sigue funcionando ese mes y PAMPA avisa al Cliente para acordar un plan acorde a su volumen.`,
            "Los cargos de Meta por mensajes que inicia el negocio (plantillas) no están incluidos: Meta los factura directamente al Cliente en su cuenta.",
            "Las respuestas generadas con inteligencia artificial pueden contener errores. El asistente no confirma pagos, reservas, envíos ni descuentos y deriva a una persona del Cliente cuando hace falta. El Cliente es responsable de revisar las conversaciones, de la información que carga y de lo que ofrece a sus clientes.",
            "Respecto de los datos personales de quienes escriben al número, el Cliente es el responsable de la base de datos y PAMPA actúa como encargado del tratamiento: los usa solo para operar el asistente, según las instrucciones del Cliente y la Política de privacidad. Las conversaciones se conservan 90 días y luego se eliminan.",
            "El Cliente puede dar de baja solo el asistente y conservar el plan PAMPA, con el mismo aviso y efecto que la baja del servicio (punto 7). El cargo de alta, si lo hubo, no se reintegra, salvo lo previsto en el punto 6.",
          ]}
        />
      </LegalSection>

      <LegalSection title="13. Uso aceptable">
        <p>El Cliente se compromete a no:</p>
        <LegalList
          items={[
            "usar PAMPA para actividades ilícitas o para vender productos prohibidos;",
            "cargar contenido que infrinja derechos de terceros;",
            "intentar acceder a cuentas o datos ajenos, vulnerar la seguridad o sobrecargar el servicio;",
            "revender o sublicenciar el servicio sin autorización.",
          ]}
        />
        <p>PAMPA puede suspender cuentas que incumplan estas reglas, con aviso previo salvo urgencia.</p>
      </LegalSection>

      <LegalSection title="14. Disponibilidad y soporte">
        <p>
          PAMPA trabaja para que el servicio esté disponible de forma continua, pero puede haber interrupciones por
          mantenimiento, actualizaciones o fallas de proveedores externos. Cuando sea posible, los mantenimientos
          programados se avisarán con anticipación.
        </p>
      </LegalSection>

      <LegalSection title="15. Responsabilidad">
        <p>
          En la medida permitida por la ley, PAMPA no responde por lucro cesante, pérdida de ventas ni daños indirectos,
          ni por fallas de servicios de terceros (Mercado Pago, transportistas, proveedores de internet, etc.). La
          responsabilidad total de PAMPA frente al Cliente se limita al monto abonado por el Cliente en los últimos 3
          meses de servicio. Esta limitación no aplica en casos de dolo o culpa grave, ni cuando la ley lo impida.
        </p>
      </LegalSection>

      <LegalSection title="16. Propiedad intelectual">
        <p>
          El software, la marca PAMPA y sus diseños pertenecen a su titular. La suscripción otorga al Cliente un derecho
          de uso personal, no exclusivo e intransferible mientras esté vigente. El Cliente conserva todos los derechos
          sobre su información y sus contenidos.
        </p>
      </LegalSection>

      <LegalSection title="17. Cambios en estos Términos">
        <p>
          PAMPA puede actualizar estos Términos. Los cambios relevantes se avisarán por correo electrónico con al menos
          30 días de anticipación. Si el Cliente no está de acuerdo, puede dar de baja el servicio; si continúa usándolo
          después de esa fecha, se entiende que acepta la nueva versión.
        </p>
      </LegalSection>

      <LegalSection title="18. Ley aplicable y jurisdicción">
        <p>
          Estos Términos se rigen por las leyes de la República Argentina. Ante cualquier controversia, las partes se
          someten a los tribunales ordinarios de {LEGAL.jurisdiction}, sin perjuicio de los derechos que la ley reconoce
          a quienes revistan el carácter de consumidores.
        </p>
      </LegalSection>

      <LegalSection title="19. Contacto">
        <p>
          Consultas sobre estos Términos: <ContactEmail />. Versión {LEGAL.termsVersion}.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
