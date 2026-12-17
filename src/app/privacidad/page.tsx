import {
  ContactEmail,
  LegalDocument,
  LegalList,
  LegalSection,
} from "@/components/legal/legal-document";
import { legalHolder } from "@/lib/legal";

export const metadata = {
  title: "Privacidad | PAMPA",
  description: "Política de privacidad de PAMPA.",
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      eyebrow="Privacidad"
      title="Política de privacidad"
      updated="17 de diciembre de 2026"
    >
      <LegalSection title="1. Responsable">
        <p>
          Esta política explica cómo PAMPA, prestado por {legalHolder()}, trata
          los datos personales, conforme la Ley 25.326 de Protección de los
          Datos Personales y su normativa complementaria. Contacto:{" "}
          <ContactEmail />.
        </p>
      </LegalSection>

      <LegalSection title="2. Qué datos tratamos">
        <LegalList
          items={[
            "Datos de cuenta: nombre, apellido, correo electrónico y contraseña (guardada cifrada, nunca en texto plano).",
            "Datos de la empresa: razón social, CUIT, condición fiscal, domicilio y datos de contacto.",
            "Información de gestión que carga el Cliente: productos, stock, clientes, proveedores, ventas, cobros e imágenes.",
            "Datos de compradores del catálogo online: nombre, correo, teléfono, dirección de entrega y detalle del pedido.",
            "Datos técnicos: dirección IP, registros de acceso y de seguridad, y cookies de sesión necesarias para iniciar sesión.",
          ]}
        />
        <p>
          PAMPA no ve ni guarda los datos de tarjetas: los pagos online se
          ingresan directamente en Mercado Pago.
        </p>
      </LegalSection>

      <LegalSection title="3. Para qué los usamos">
        <LegalList
          items={[
            "Prestar el servicio, administrar la cuenta y brindar soporte.",
            "Procesar pedidos del catálogo y enviar los correos asociados (confirmaciones, avisos de estado).",
            "Facturar la suscripción y comunicar novedades importantes del servicio.",
            "Proteger la seguridad de las cuentas y prevenir fraudes o abusos.",
          ]}
        />
        <p>
          No vendemos ni alquilamos datos personales, ni los usamos con fines
          publicitarios.
        </p>
      </LegalSection>

      <LegalSection title="4. Datos de los clientes de cada comercio">
        <p>
          Respecto de los datos que cada Cliente carga sobre sus propios
          clientes y compradores, el Cliente es el responsable de esa base de
          datos y PAMPA actúa como encargado del tratamiento (artículo 25 de la
          Ley 25.326): los trata solo para prestar el servicio, por cuenta del
          Cliente, con deber de confidencialidad, y los elimina al finalizar el
          servicio según los Términos y Condiciones. Los compradores que quieran
          ejercer sus derechos sobre esos datos pueden dirigirse al comercio o a
          PAMPA, que lo derivará al comercio.
        </p>
      </LegalSection>

      <LegalSection title="5. Asistente de PAMPA por WhatsApp">
        <p>
          Si escribís al número de WhatsApp de PAMPA, te responde un asistente
          automático con inteligencia artificial. Para responderte tratamos tu
          número de WhatsApp, el nombre de tu perfil y los mensajes de la
          conversación, y los datos que decidas darnos (por ejemplo, tu nombre,
          tu comercio, tu ciudad o tu correo) para contactarte sobre PAMPA.
        </p>
        <LegalList
          items={[
            "Los mensajes se procesan con OpenAI para generar las respuestas y se envían a través de WhatsApp (Meta).",
            "Guardamos los mensajes de la conversación durante 90 días; luego se eliminan automáticamente.",
            "Los datos de contacto que nos des se conservan para la gestión comercial hasta que pidas su supresión.",
            "Podés pedir en cualquier momento que una persona del equipo te atienda, o que borremos la conversación y tus datos escribiendo a la dirección de contacto.",
          ]}
        />
      </LegalSection>

      <LegalSection title="6. Proveedores que nos ayudan a prestar el servicio">
        <p>
          Compartimos datos solo con los proveedores necesarios para operar
          PAMPA:
        </p>
        <LegalList
          items={[
            "Railway: servidores y base de datos.",
            "Netlify: sitio web e imágenes de productos.",
            "Resend: envío de correos transaccionales.",
            "OpenAI: procesamiento de las consultas a PAMPA IA, de los audios que se graban para cargar equipos (PAMPA no los guarda) y de los mensajes al asistente de WhatsApp.",
            "Meta (WhatsApp): mensajería con el asistente de PAMPA, solo si nos escribís por WhatsApp.",
            "Mercado Pago: cobros online, cuando el comercio lo habilita.",
            "Envia.com: cotización y gestión de envíos, cuando el comercio lo habilita.",
          ]}
        />
        <p>
          Algunos de estos proveedores tienen servidores fuera de Argentina
          (principalmente en Estados Unidos). Los seleccionamos porque aplican
          medidas de seguridad y confidencialidad adecuadas. Al usar PAMPA, el
          titular de los datos presta su consentimiento para esta transferencia
          internacional. También podemos revelar datos cuando lo exija una
          autoridad competente.
        </p>
      </LegalSection>

      <LegalSection title="7. Cookies">
        <p>
          Usamos únicamente cookies necesarias para mantener la sesión iniciada
          y el carrito del catálogo. No usamos cookies publicitarias ni de
          seguimiento de terceros.
        </p>
      </LegalSection>

      <LegalSection title="8. Conservación">
        <p>
          Conservamos los datos mientras la cuenta esté activa. Tras la baja, el
          Cliente tiene 30 días para pedir una copia; luego los datos se
          eliminan, salvo los que debamos conservar por obligación legal. Las
          copias de seguridad se eliminan en su ciclo normal de rotación.
        </p>
      </LegalSection>

      <LegalSection title="9. Seguridad">
        <p>
          Aplicamos medidas técnicas y organizativas razonables: conexiones
          cifradas (HTTPS), contraseñas cifradas, separación de datos entre
          empresas, control de permisos por rol, registros de seguridad y copias
          de seguridad. Ningún sistema es infalible; si detectamos un incidente
          que afecte tus datos, te lo informaremos.
        </p>
      </LegalSection>

      <LegalSection title="10. Tus derechos">
        <p>
          Podés solicitar el acceso, la rectificación, la actualización o la
          supresión de tus datos escribiendo a <ContactEmail />. Responderemos
          los pedidos de acceso dentro de los 10 días corridos y los de
          rectificación o supresión dentro de los 5 días hábiles, conforme la
          Ley 25.326.
        </p>
        <p>
          El titular de los datos personales tiene la facultad de ejercer el
          derecho de acceso a los mismos en forma gratuita a intervalos no
          inferiores a seis meses, salvo que se acredite un interés legítimo al
          efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley
          Nº 25.326.
        </p>
        <p>
          La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de
          Órgano de Control de la Ley Nº 25.326, tiene la atribución de atender
          las denuncias y reclamos que interpongan quienes resulten afectados en
          sus derechos por incumplimiento de las normas vigentes en materia de
          protección de datos personales.
        </p>
      </LegalSection>

      <LegalSection title="11. Menores de edad">
        <p>
          PAMPA está dirigido a comercios y empresas. No está destinado a
          menores de 18 años.
        </p>
      </LegalSection>

      <LegalSection title="12. Cambios en esta política">
        <p>
          Podemos actualizar esta política. Publicaremos la versión vigente en
          esta página y avisaremos por correo los cambios relevantes.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
