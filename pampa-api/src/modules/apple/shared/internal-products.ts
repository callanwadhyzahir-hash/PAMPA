import type { TransactionClient } from '../../inventory/stock/repositories/stock.repository';

/**
 * Sale lines must reference a product. Serialized devices, repair services
 * card surcharges and goods not loaded in the catalog yet are priced per
 * unit/order, so they hang from hidden per-company products (tax included in the price, no stock tracking).
 */
export const INTERNAL_PRODUCTS = {
  DEVICE: {
    code: 'PAMPA-EQUIPO',
    name: 'Equipo con IMEI',
    productType: 'PRODUCT',
  },
  REPAIR: {
    code: 'PAMPA-SERVICIO-TECNICO',
    name: 'Servicio técnico',
    productType: 'SERVICE',
  },
  SURCHARGE: {
    code: 'PAMPA-RECARGO',
    name: 'Recargo por tarjeta',
    productType: 'SERVICE',
  },
  UNLISTED: {
    code: 'PAMPA-SIN-CARGAR',
    name: 'Producto sin cargar',
    productType: 'PRODUCT',
  },
} as const;

export type InternalProductKind = keyof typeof INTERNAL_PRODUCTS;

export function isInternalProductCode(code: string): boolean {
  return Object.values(INTERNAL_PRODUCTS).some((item) => item.code === code);
}

export async function ensureInternalProduct(
  tx: TransactionClient,
  companyId: string,
  kind: InternalProductKind,
): Promise<string> {
  const definition = INTERNAL_PRODUCTS[kind];
  const existing = await tx.product.findFirst({
    where: { company_id: companyId, code: definition.code },
    select: { id: true, is_active: true },
  });
  if (existing) {
    if (!existing.is_active) {
      await tx.product.update({
        where: { id: existing.id },
        data: { is_active: true },
      });
    }
    return existing.id;
  }
  const created = await tx.product.create({
    data: {
      company_id: companyId,
      code: definition.code,
      name: definition.name,
      description:
        'Producto interno de PAMPA: agrupa equipos con IMEI, servicios técnicos y recargos en las ventas.',
      product_type: definition.productType,
      tracks_stock: false,
      tax_rate: 0,
      sale_price: 0,
      cost: 0,
    },
    select: { id: true },
  });
  return created.id;
}
