// Spanish presentation for backend enum codes. The API keeps stable English
// codes; every screen should go through these helpers instead of printing them.

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  INITIAL: "Stock inicial",
  PURCHASE: "Ingreso de mercadería",
  ADJUSTMENT_IN: "Ajuste (entrada)",
  ADJUSTMENT_OUT: "Ajuste (salida)",
  SALE: "Venta",
  SALE_CANCEL: "Anulación de venta",
  RETURN_IN: "Devolución (entrada)",
  RETURN_OUT: "Devolución (salida)",
  TRANSFER: "Transferencia",
  TRANSFER_IN: "Transferencia (entrada)",
  TRANSFER_OUT: "Transferencia (salida)",
};

export function movementTypeLabel(type: string) {
  return MOVEMENT_TYPE_LABELS[type] ?? type.replaceAll("_", " ").toLowerCase();
}

const SYSTEM_ROLE_LABELS: Record<string, { name: string; description: string }> = {
  OWNER: { name: "Dueño", description: "Acceso total, incluidos costos y ganancias." },
  SUPERVISOR: {
    name: "Encargado",
    description: "Mostrador y taller juntos, más anular ventas, ajustar stock y cargar productos. No ve costos.",
  },
  FRONT_DESK: {
    name: "Atención al público",
    description: "Recibe equipos, vende, cobra, atiende clientes y WhatsApp e ingresa mercadería. No ve costos.",
  },
  TECHNICIAN: {
    name: "Técnico",
    description: "Diagnostica, repara, carga repuestos y cambia estados. No vende ni ve costos.",
  },
  ADMINISTRATOR: { name: "Administrador", description: "Administra todo el sistema, salvo costos y ganancias." },
  MANAGER: { name: "Gerente", description: "Gestión general de la operación." },
  SELLER: { name: "Vendedor", description: "Gestión comercial y de ventas." },
  CASHIER: { name: "Cajero", description: "Cobros y registración de pagos." },
  WAREHOUSE: { name: "Depósito", description: "Operación de inventario y depósitos." },
  ACCOUNTANT: { name: "Contador", description: "Consulta y gestión contable." },
  VIEWER: { name: "Solo lectura", description: "Rol sin permisos predeterminados." },
};

/** Display order: the roles a shop uses day to day first, custom roles last. */
const SYSTEM_ROLE_ORDER = Object.keys(SYSTEM_ROLE_LABELS);

export function compareRoles(a: RoleLike, b: RoleLike) {
  const rank = (role: RoleLike) => {
    const index = role.system_code ? SYSTEM_ROLE_ORDER.indexOf(role.system_code) : -1;
    return index === -1 ? SYSTEM_ROLE_ORDER.length : index;
  };
  return rank(a) - rank(b) || roleLabel(a).localeCompare(roleLabel(b), "es");
}

type RoleLike = {
  name: string;
  system_code?: string | null;
  description?: string | null;
};

export function roleLabel(role: RoleLike) {
  return (role.system_code && SYSTEM_ROLE_LABELS[role.system_code]?.name) || role.name;
}

export function roleDescription(role: RoleLike) {
  return (
    (role.system_code && SYSTEM_ROLE_LABELS[role.system_code]?.description) ||
    role.description ||
    null
  );
}

export function systemRoleLabel(code: string) {
  return SYSTEM_ROLE_LABELS[code]?.name ?? code;
}

const INTEGRATION_STATUS_LABELS: Record<string, string> = {
  CONNECTED: "Conectada",
  DISCONNECTED: "Desconectada",
  ERROR: "Con error",
};

export function integrationStatusLabel(status: string | null | undefined) {
  if (!status) return "—";
  return INTEGRATION_STATUS_LABELS[status] ?? status;
}
