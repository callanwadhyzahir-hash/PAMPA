import { registerTour, type Tour } from "../onboarding-registry";

/** Welcome tour for front desk staff: their "Mostrador" home. */
export const frontDeskTour: Tour = {
  id: "front-desk-home",
  title: "Tu mostrador",
  audience: ["counter"],
  welcome: true,
  steps: [
    {
      id: "welcome",
      route: "/dashboard",
      title: "Bienvenida a PAMPA",
      description:
        "Esta es tu pantalla de mostrador: desde acá recibís equipos, vendés, cobrás e ingresás mercadería. Te mostramos cómo en un minuto.",
    },
    {
      id: "actions",
      target: "frontdesk-actions",
      route: "/dashboard",
      title: "Lo que más hacés, a un toque",
      description:
        "Recibir un equipo para el taller, vender, cargar la mercadería que llegó del proveedor o buscar un cliente. Cada botón te lleva directo.",
      placement: "bottom",
    },
    {
      id: "intake",
      route: "/dashboard",
      audience: ["repairs"],
      title: "Cuando recibís un equipo",
      description:
        "Completá la prueba con el cliente adelante, imprimí el comprobante para que lo firme y la etiqueta con QR: va pegada atrás del teléfono para que el técnico la escanee.",
    },
    {
      id: "ready",
      target: "frontdesk-ready",
      route: "/dashboard",
      audience: ["repairs"],
      title: "Listos para entregar",
      description:
        "Los equipos que el taller ya terminó. Con el botón verde le avisás al cliente por WhatsApp con el mensaje ya armado. Para cobrar y entregar, abrí la orden.",
      placement: "right-start",
    },
    {
      id: "waiting",
      target: "frontdesk-waiting",
      route: "/dashboard",
      audience: ["repairs"],
      title: "Presupuestos sin responder",
      description:
        "Clientes que todavía no aprobaron el presupuesto. Mientras no respondan, el taller no puede avanzar: mandales un recordatorio con un toque.",
      placement: "left-start",
    },
    {
      id: "sidebar",
      target: "sidebar-root",
      route: "/dashboard",
      title: "El resto de tus secciones",
      description: "En el menú tenés ventas, clientes, stock y todo lo que usás en el mostrador.",
      placement: "right",
    },
    {
      id: "help-center",
      target: "help-center-trigger",
      route: "/dashboard",
      title: "Ayuda cuando la necesites",
      description: "Si querés repasar esta guía, la encontrás siempre acá.",
      placement: "bottom",
    },
  ],
};

/** Welcome tour for technicians: their "Mi banco" home. */
export const technicianTour: Tour = {
  id: "technician-bench",
  title: "Tu taller",
  audience: ["bench"],
  welcome: true,
  steps: [
    {
      id: "welcome",
      route: "/dashboard",
      title: "Bienvenido al taller",
      description:
        "Tu inicio es Mi banco: todos los equipos del taller ordenados por cuál conviene atacar primero, así no perdés tiempo revisando el estante.",
    },
    {
      id: "counters",
      target: "bench-counters",
      route: "/dashboard",
      title: "Cómo se ordena",
      description:
        "Atacar ahora: urgente, con entrega vencida o para hoy. Hacer hoy: se entrega pronto o lleva días. Puede esperar: sin apuro. No se puede avanzar: falta que el cliente apruebe o el repuesto.",
      placement: "bottom",
    },
    {
      id: "filter",
      target: "bench-filter",
      route: "/dashboard",
      title: "Todos o solo los tuyos",
      description:
        "En Míos ves los equipos que tenés asignados. Para quedarte con uno, abrí su ficha y tocá “Me la quedo”.",
      placement: "bottom",
    },
    {
      id: "list",
      target: "bench-list",
      route: "/dashboard",
      title: "La ficha de cada equipo",
      description:
        "Tocá un equipo para ver la falla, cómo entró, el desbloqueo y las notas, y para pasarlo a diagnóstico, reparación o listo.",
      placement: "bottom",
    },
    {
      id: "qr",
      route: "/dashboard",
      title: "El QR de la etiqueta",
      description:
        "Cada teléfono del estante tiene pegada una etiqueta con QR. Escanealo con la cámara del celular y te abre la misma ficha, sin buscar nada.",
    },
    {
      id: "help-center",
      target: "help-center-trigger",
      route: "/dashboard",
      title: "Ayuda cuando la necesites",
      description: "Si querés repasar esta guía, la encontrás siempre acá.",
      placement: "bottom",
    },
  ],
};

registerTour(frontDeskTour);
registerTour(technicianTour);
