// Spanish presentation for backend enum codes. The API keeps stable English
// codes; every screen should go through these helpers instead of printing them.

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  INITIAL: "Stock inicial",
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
  OWNER: { name: "Propietario", description: "Propietario protegido de la empresa." },
  ADMINISTRATOR: { name: "Administrador", description: "Administración operativa de la empresa." },
  MANAGER: { name: "Encargado", description: "Gestión general de la operación." },
  SELLER: { name: "Vendedor", description: "Gestión comercial y de ventas." },
  CASHIER: { name: "Cajero", description: "Cobros y registración de pagos." },
  WAREHOUSE: { name: "Depósito", description: "Operación de inventario y depósitos." },
  ACCOUNTANT: { name: "Contador", description: "Consulta y gestión contable." },
  VIEWER: { name: "Solo lectura", description: "Rol sin permisos predeterminados." },
};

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
