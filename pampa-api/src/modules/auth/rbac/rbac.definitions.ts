export const SYSTEM_ROLE_CODES = [
  'OWNER',
  'ADMINISTRATOR',
  'MANAGER',
  'SELLER',
  'CASHIER',
  'WAREHOUSE',
  'ACCOUNTANT',
  'VIEWER',
  'TECHNICIAN',
  'FRONT_DESK',
  'SUPERVISOR',
] as const;

export type SystemRoleCode = (typeof SYSTEM_ROLE_CODES)[number];

export interface PermissionDefinition {
  code: string;
  name: string;
  module: string;
  description: string;
}

export interface SystemRoleDefinition {
  code: SystemRoleCode;
  name: string;
  description: string;
}

/**
 * Costs, margins and profits. Only the owner has it by default; the API strips
 * cost fields from every response for users without it (see
 * CostVisibilityInterceptor) and only a holder can grant it to a role.
 */
export const COSTS_PERMISSION = 'costs.read';

const permission = (
  code: string,
  name: string,
  module: string,
  description: string,
): PermissionDefinition => ({ code, name, module, description });

export const TENANT_PERMISSIONS = [
  permission(
    'companies.read',
    'Ver empresa',
    'companies',
    'Consultar la empresa autenticada.',
  ),
  permission(
    'companies.update',
    'Actualizar empresa',
    'companies',
    'Actualizar la empresa autenticada.',
  ),
  permission(
    'branches.read',
    'Ver sucursales',
    'branches',
    'Consultar sucursales de la empresa.',
  ),
  permission(
    'branches.create',
    'Crear sucursales',
    'branches',
    'Crear sucursales en la empresa.',
  ),
  permission(
    'branches.update',
    'Actualizar sucursales',
    'branches',
    'Actualizar sucursales de la empresa.',
  ),
  permission(
    'branches.delete',
    'Eliminar sucursales',
    'branches',
    'Eliminar sucursales de la empresa.',
  ),
  permission(
    'users.read',
    'Ver usuarios',
    'users',
    'Consultar usuarios de la empresa.',
  ),
  permission(
    'users.create',
    'Crear usuarios',
    'users',
    'Crear usuarios en la empresa.',
  ),
  permission(
    'users.update',
    'Actualizar usuarios',
    'users',
    'Actualizar usuarios de la empresa.',
  ),
  permission(
    'users.delete',
    'Eliminar usuarios',
    'users',
    'Eliminar usuarios de la empresa.',
  ),
  permission(
    'users.assign_roles',
    'Asignar roles',
    'users',
    'Asignar roles permitidos a usuarios de la empresa.',
  ),
  permission(
    'roles.read',
    'Ver roles',
    'roles',
    'Consultar roles de la empresa.',
  ),
  permission(
    'roles.create',
    'Crear roles',
    'roles',
    'Crear roles personalizados en la empresa.',
  ),
  permission(
    'roles.update',
    'Actualizar roles',
    'roles',
    'Actualizar roles personalizados de la empresa.',
  ),
  permission(
    'roles.delete',
    'Eliminar roles',
    'roles',
    'Eliminar roles personalizados de la empresa.',
  ),
  permission(
    'roles.assign_permissions',
    'Asignar permisos',
    'roles',
    'Asignar permisos permitidos a roles de la empresa.',
  ),
  permission(
    'permissions.read',
    'Ver permisos',
    'permissions',
    'Consultar el catalogo global de permisos tenant.',
  ),
  permission(
    'products.read',
    'Ver productos',
    'products',
    'Consultar productos de la empresa.',
  ),
  permission(
    'products.create',
    'Crear productos',
    'products',
    'Crear productos en la empresa.',
  ),
  permission(
    'products.update',
    'Actualizar productos',
    'products',
    'Actualizar productos de la empresa.',
  ),
  permission(
    'products.delete',
    'Eliminar productos',
    'products',
    'Eliminar productos de la empresa.',
  ),
  permission(
    'product_categories.read',
    'Ver categorias de producto',
    'product_categories',
    'Consultar categorias de producto.',
  ),
  permission(
    'product_categories.create',
    'Crear categorias de producto',
    'product_categories',
    'Crear categorias de producto.',
  ),
  permission(
    'product_categories.update',
    'Actualizar categorias de producto',
    'product_categories',
    'Actualizar categorias de producto.',
  ),
  permission(
    'product_categories.delete',
    'Eliminar categorias de producto',
    'product_categories',
    'Eliminar categorias de producto.',
  ),
  permission(
    'warehouses.read',
    'Ver depositos',
    'warehouses',
    'Consultar depositos de la empresa.',
  ),
  permission(
    'warehouses.create',
    'Crear depositos',
    'warehouses',
    'Crear depositos en la empresa.',
  ),
  permission(
    'warehouses.update',
    'Actualizar depositos',
    'warehouses',
    'Actualizar depositos de la empresa.',
  ),
  permission(
    'warehouses.delete',
    'Eliminar depositos',
    'warehouses',
    'Eliminar depositos de la empresa.',
  ),
  permission(
    'stock.read',
    'Ver stock',
    'stock',
    'Consultar stock de la empresa.',
  ),
  permission(
    'stock.adjust',
    'Ajustar stock',
    'stock',
    'Registrar ajustes auditables de stock.',
  ),
  permission(
    'stock.transfer',
    'Transferir stock',
    'stock',
    'Transferir stock entre depositos autorizados.',
  ),
  permission(
    'stock_movements.read',
    'Ver movimientos de stock',
    'stock_movements',
    'Consultar movimientos de stock.',
  ),
  permission(
    'stock.receive',
    'Ingresar mercadería',
    'stock',
    'Cargar entradas de mercadería (compras, reposición, devoluciones) sin poder bajar stock.',
  ),
  permission(
    'stock_movements.create',
    'Crear movimientos de stock',
    'stock_movements',
    'Registrar movimientos de stock autorizados.',
  ),
  permission(
    'clients.read',
    'Ver clientes',
    'clients',
    'Consultar clientes de la empresa.',
  ),
  permission(
    'clients.create',
    'Crear clientes',
    'clients',
    'Crear clientes en la empresa.',
  ),
  permission(
    'clients.update',
    'Actualizar clientes',
    'clients',
    'Actualizar clientes de la empresa.',
  ),
  permission(
    'clients.delete',
    'Eliminar clientes',
    'clients',
    'Eliminar clientes de la empresa.',
  ),
  permission(
    'sales.read',
    'Ver ventas',
    'sales',
    'Consultar ventas de la empresa.',
  ),
  permission(
    'sales.create',
    'Crear ventas',
    'sales',
    'Registrar ventas en la empresa.',
  ),
  permission(
    'sales.update',
    'Actualizar ventas',
    'sales',
    'Actualizar ventas permitidas.',
  ),
  permission(
    'sales.cancel',
    'Cancelar ventas',
    'sales',
    'Cancelar ventas mediante un flujo auditable.',
  ),
  permission(
    'payments.read',
    'Ver pagos',
    'payments',
    'Consultar pagos de la empresa.',
  ),
  permission(
    'payments.create',
    'Crear pagos',
    'payments',
    'Registrar pagos de la empresa.',
  ),
  permission(
    'payments.refund',
    'Reembolsar pagos',
    'payments',
    'Registrar reembolsos auditables.',
  ),
  permission(
    'invoices.read',
    'Ver comprobantes',
    'invoices',
    'Consultar comprobantes de la empresa.',
  ),
  permission(
    'invoices.create',
    'Crear comprobantes',
    'invoices',
    'Emitir comprobantes de la empresa.',
  ),
  permission(
    'invoices.cancel',
    'Cancelar comprobantes',
    'invoices',
    'Cancelar comprobantes mediante un flujo auditable.',
  ),
  permission(
    'integrations.mercadolibre.read',
    'Ver integración Mercado Libre',
    'integrations',
    'Consultar estado, publicaciones y órdenes de Mercado Libre.',
  ),
  permission(
    'integrations.mercadolibre.manage',
    'Gestionar integración Mercado Libre',
    'integrations',
    'Conectar, desconectar, sincronizar y vincular publicaciones de Mercado Libre.',
  ),
  permission(
    'catalog.read',
    'Ver catálogo público',
    'catalog',
    'Consultar la configuración del catálogo público de la empresa.',
  ),
  permission(
    'catalog.manage',
    'Gestionar catálogo público',
    'catalog',
    'Activar, configurar y publicar productos en el catálogo público.',
  ),
  permission(
    'catalog_orders.read',
    'Ver pedidos del catálogo',
    'catalog_orders',
    'Consultar pedidos recibidos desde el catálogo público.',
  ),
  permission(
    'catalog_orders.manage',
    'Gestionar pedidos del catálogo',
    'catalog_orders',
    'Aceptar, rechazar, cancelar y convertir en venta pedidos del catálogo público.',
  ),
  permission(
    'apple.devices.read',
    'Ver equipos con IMEI',
    'apple',
    'Consultar el stock de equipos, su historial y garantías.',
  ),
  permission(
    'apple.devices.manage',
    'Gestionar equipos con IMEI',
    'apple',
    'Cargar, importar, editar y cambiar el estado de equipos.',
  ),
  permission(
    'apple.repairs.read',
    'Ver servicio técnico',
    'apple',
    'Consultar órdenes de reparación.',
  ),
  permission(
    'apple.repairs.manage',
    'Gestionar servicio técnico',
    'apple',
    'Crear órdenes, cambiar estados, usar repuestos y cobrar reparaciones.',
  ),
  permission(
    'apple.exchange_rate.manage',
    'Actualizar cotización del dólar',
    'apple',
    'Cargar la cotización USD usada para convertir precios.',
  ),
  permission(
    'ai.use',
    'Usar PAMPA IA',
    'ai',
    'Consultar al asistente de PAMPA IA.',
  ),
  permission(
    'ai.usage.read',
    'Ver consumo de PAMPA IA',
    'ai',
    'Consultar el consumo de créditos de PAMPA IA de la empresa.',
  ),
  permission(
    'agents.inbox',
    'Atender WhatsApp',
    'agents',
    'Ver las conversaciones del asistente de WhatsApp, responder a mano y pausar el bot.',
  ),
  permission(
    COSTS_PERMISSION,
    'Ver costos, ganancias y facturación',
    'finance',
    'Ver costos de productos, repuestos y equipos, márgenes, ganancias, facturación total y reportes. Sin este permiso el sistema no envía esos datos.',
  ),
] as const satisfies readonly PermissionDefinition[];

export const SYSTEM_ROLES: readonly SystemRoleDefinition[] = [
  {
    code: 'OWNER',
    name: 'Propietario',
    description: 'Propietario protegido de la empresa.',
  },
  {
    code: 'ADMINISTRATOR',
    name: 'Administrador',
    description: 'Administracion operativa de la empresa.',
  },
  {
    code: 'MANAGER',
    name: 'Gerente',
    description: 'Gestion general de la operacion.',
  },
  {
    code: 'SELLER',
    name: 'Vendedor',
    description: 'Gestion comercial y de ventas.',
  },
  {
    code: 'CASHIER',
    name: 'Cajero',
    description: 'Cobros y registracion de pagos.',
  },
  {
    code: 'WAREHOUSE',
    name: 'Deposito',
    description: 'Operacion de inventario y depositos.',
  },
  {
    code: 'ACCOUNTANT',
    name: 'Contador',
    description: 'Consulta y gestion contable.',
  },
  {
    code: 'VIEWER',
    name: 'Consulta',
    description: 'Rol sin permisos predeterminados.',
  },
  {
    code: 'TECHNICIAN',
    name: 'Técnico',
    description:
      'Servicio técnico: diagnostica, repara, carga repuestos y cambia estados. No vende ni ve costos.',
  },
  {
    code: 'FRONT_DESK',
    name: 'Atención al público',
    description:
      'Mostrador: recibe equipos, vende, cobra, atiende clientes y WhatsApp e ingresa mercadería. No ve costos.',
  },
  {
    code: 'SUPERVISOR',
    name: 'Encargado',
    description:
      'Atención al público y técnico juntos, más anular ventas, ajustar stock y cargar productos. No ve costos.',
  },
];

const allPermissionCodes = TENANT_PERMISSIONS.map(({ code }) => code);
const allButCosts = allPermissionCodes.filter(
  (code) => code !== COSTS_PERMISSION,
);

const TECHNICIAN_PERMISSIONS = [
  // Shop name, CUIT and phone printed on receipts and labels.
  'companies.read',
  'products.read',
  'product_categories.read',
  'warehouses.read',
  'stock.read',
  'clients.read',
  'apple.devices.read',
  'apple.repairs.read',
  'apple.repairs.manage',
  'ai.use',
];

const FRONT_DESK_PERMISSIONS = [
  // Shop name, CUIT and phone printed on receipts and labels.
  'companies.read',
  'products.read',
  'product_categories.read',
  'warehouses.read',
  'stock.read',
  'stock.receive',
  'stock_movements.read',
  'clients.read',
  'clients.create',
  'clients.update',
  'sales.read',
  'sales.create',
  'sales.update',
  'payments.read',
  'payments.create',
  'invoices.read',
  'invoices.create',
  'catalog.read',
  'catalog_orders.read',
  'catalog_orders.manage',
  'apple.devices.read',
  'apple.repairs.read',
  'apple.repairs.manage',
  'agents.inbox',
  'ai.use',
];

const SUPERVISOR_PERMISSIONS = [
  ...new Set([
    ...FRONT_DESK_PERMISSIONS,
    ...TECHNICIAN_PERMISSIONS,
    'companies.read',
    'branches.read',
    'users.read',
    'products.create',
    'products.update',
    'product_categories.create',
    'product_categories.update',
    'stock.adjust',
    'stock.transfer',
    'stock_movements.create',
    'sales.cancel',
    'payments.refund',
    'catalog.manage',
    'integrations.mercadolibre.read',
    'apple.devices.manage',
    'apple.exchange_rate.manage',
    'ai.usage.read',
  ]),
];

export const ROLE_PERMISSION_MATRIX: Readonly<
  Record<SystemRoleCode, readonly string[]>
> = {
  OWNER: allPermissionCodes,
  ADMINISTRATOR: allButCosts,
  MANAGER: [
    'companies.read',
    'branches.read',
    'products.read',
    'products.create',
    'products.update',
    'products.delete',
    'product_categories.read',
    'product_categories.create',
    'product_categories.update',
    'product_categories.delete',
    'warehouses.read',
    'stock.read',
    'stock.adjust',
    'stock.transfer',
    'stock_movements.read',
    'clients.read',
    'clients.create',
    'clients.update',
    'clients.delete',
    'sales.read',
    'sales.create',
    'sales.update',
    'sales.cancel',
    'payments.read',
    'invoices.read',
    'integrations.mercadolibre.read',
    'integrations.mercadolibre.manage',
    'catalog.read',
    'catalog.manage',
    'catalog_orders.read',
    'catalog_orders.manage',
    'apple.devices.read',
    'apple.devices.manage',
    'apple.repairs.read',
    'apple.repairs.manage',
    'apple.exchange_rate.manage',
    'ai.use',
    'ai.usage.read',
    'agents.inbox',
  ],
  SELLER: [
    'products.read',
    'product_categories.read',
    'stock.read',
    'clients.read',
    'clients.create',
    'clients.update',
    'sales.read',
    'sales.create',
    'sales.update',
    'payments.read',
    'integrations.mercadolibre.read',
    'catalog.read',
    'catalog_orders.read',
    'catalog_orders.manage',
    'apple.devices.read',
    'apple.repairs.read',
    'apple.repairs.manage',
    'agents.inbox',
  ],
  CASHIER: [
    'products.read',
    'apple.devices.read',
    'clients.read',
    'sales.read',
    'payments.read',
    'payments.create',
  ],
  WAREHOUSE: [
    'products.read',
    'product_categories.read',
    'warehouses.read',
    'stock.read',
    'stock.adjust',
    'stock.transfer',
    'stock_movements.read',
    'stock_movements.create',
    'apple.devices.read',
    'apple.devices.manage',
  ],
  ACCOUNTANT: [
    'companies.read',
    'clients.read',
    'sales.read',
    'payments.read',
    'invoices.read',
    'invoices.create',
    'invoices.cancel',
  ],
  VIEWER: [],
  TECHNICIAN: TECHNICIAN_PERMISSIONS,
  FRONT_DESK: FRONT_DESK_PERMISSIONS,
  SUPERVISOR: SUPERVISOR_PERMISSIONS,
};
