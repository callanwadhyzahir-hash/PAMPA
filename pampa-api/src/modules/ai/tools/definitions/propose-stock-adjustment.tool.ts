import { randomUUID } from 'node:crypto';

import type { ProductsService } from '../../../catalog/products/products.service';
import type { StockService } from '../../../inventory/stock/stock.service';
import { STOCK_PERMISSIONS } from '../../../inventory/stock/stock.permissions';
import type { WarehousesService } from '../../../inventory/warehouses/warehouses.service';
import type { AiTool } from '../ai-tool';
import { asOptionalString } from '../tool-args.util';

export const STOCK_ADJUSTMENT_PROPOSAL_KIND = 'stock_adjustment';

/** Suffix appended to every AI-proposed movement reason so stock_movement.observations always shows the change came from a PAMPA IA proposal the user confirmed. */
export const AI_REASON_SUFFIX = ' (propuesto por PAMPA IA)';
const DEFAULT_REASON = 'Ajuste solicitado al asistente';
const MAX_QUANTITY = 1_000_000;

type Operation = 'add' | 'remove' | 'set';

/**
 * What the chat UI renders as a "Confirmar / Cancelar" card. Executing it is
 * the frontend's job, through the regular POST /stock/adjustments endpoint
 * with the user's own session and RBAC — PAMPA IA itself never writes.
 */
export interface StockAdjustmentProposal {
  id: string;
  kind: typeof STOCK_ADJUSTMENT_PROPOSAL_KIND;
  productId: string;
  productName: string;
  sku: string;
  variantId: string | null;
  variantLabel: string | null;
  warehouseId: string;
  warehouseName: string;
  unit: string;
  currentQuantity: number;
  movementType: 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT';
  quantity: number;
  resultingQuantity: number;
  reason: string;
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function parseQuantity(args: Record<string, unknown>): number | null {
  const raw = args.quantity;
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > MAX_QUANTITY) {
    return null;
  }
  return round3(value);
}

function parseOperation(args: Record<string, unknown>): Operation | null {
  const raw = args.operation;
  return raw === 'add' || raw === 'remove' || raw === 'set' ? raw : null;
}

/**
 * Prepares — but never executes — a stock adjustment. It only reads
 * (products, warehouses, current stock), so it is a `readOnly` tool; the
 * gateway surfaces the returned proposal to the chat UI, where the user
 * confirms it and the frontend calls the normal adjustment endpoint.
 * Requires stock.adjust so a user who couldn't apply the change never even
 * gets offered it.
 */
export function createProposeStockAdjustmentTool(
  productsService: ProductsService,
  stockService: StockService,
  warehousesService: WarehousesService,
): AiTool {
  return {
    name: 'propose_stock_adjustment',
    description:
      'Prepara una PROPUESTA de ajuste de stock (sumar, restar o fijar la cantidad de un producto en un depósito). NO modifica nada: el usuario la ve como una tarjeta y la confirma con un botón. Usala cuando el usuario pida cargar, sumar, descontar o corregir stock.',
    inputSchema: {
      type: 'object',
      properties: {
        product: {
          type: 'string',
          description: 'SKU, código de barras o nombre del producto.',
        },
        variant: {
          type: 'string',
          description:
            'Nombre de la variante (ej. "Talle M / Rojo"), solo si el producto tiene variantes.',
        },
        warehouse: {
          type: 'string',
          description:
            'Nombre del depósito. Si se omite se usa el depósito principal.',
        },
        operation: {
          type: 'string',
          enum: ['add', 'remove', 'set'],
          description:
            'add = sumar unidades, remove = descontar unidades, set = dejar el stock en una cantidad exacta.',
        },
        quantity: {
          type: 'number',
          description:
            'Cantidad a sumar/descontar, o cantidad final si operation = set.',
        },
        reason: {
          type: 'string',
          description: 'Motivo del ajuste, en pocas palabras.',
        },
      },
      required: ['product', 'operation', 'quantity'],
    },
    permission: STOCK_PERMISSIONS.adjust,
    readOnly: true,
    handler: async (args, context) => {
      const productQuery = asOptionalString(args, 'product', 100);
      const operation = parseOperation(args);
      const quantity = parseQuantity(args);
      if (!productQuery || !operation || quantity === null) {
        return {
          error: 'INVALID_ARGUMENTS',
          message:
            'Falta el producto, la operación (add/remove/set) o una cantidad válida.',
        };
      }
      if (operation !== 'set' && quantity <= 0) {
        return {
          error: 'INVALID_ARGUMENTS',
          message: 'La cantidad a sumar o descontar debe ser mayor a 0.',
        };
      }

      // 1. Product — exact SKU/barcode/name match wins; otherwise it must be unambiguous.
      const { items } = await productsService.findAll(context, {
        search: productQuery,
        isActive: true,
        page: 1,
        limit: 10,
      });
      const wanted = normalize(productQuery);
      const exact = items.filter(
        (item) =>
          normalize(item.code) === wanted ||
          (item.barcode !== null && normalize(item.barcode) === wanted) ||
          normalize(item.name) === wanted,
      );
      const matches = exact.length > 0 ? exact : items;
      if (matches.length === 0) {
        return {
          error: 'PRODUCT_NOT_FOUND',
          message: `No encontré ningún producto activo que coincida con "${productQuery}".`,
        };
      }
      if (matches.length > 1) {
        return {
          error: 'AMBIGUOUS_PRODUCT',
          message:
            'Hay varios productos posibles; pedile al usuario que elija uno.',
          candidates: matches.map((item) => ({
            sku: item.code,
            name: item.name,
          })),
        };
      }
      const product = matches[0];
      if (!product.tracks_stock) {
        return {
          error: 'PRODUCT_WITHOUT_STOCK_CONTROL',
          message: `"${product.name}" no lleva control de stock.`,
        };
      }

      // 2. Variant — required (and must match) when the product has variants.
      const variants = product.product_variant;
      let variant: { id: string; label: string } | null = null;
      if (variants.length > 0) {
        const variantQuery = asOptionalString(args, 'variant', 100);
        const found = variantQuery
          ? variants.filter(
              (item) => normalize(item.label) === normalize(variantQuery),
            )
          : [];
        if (found.length !== 1) {
          return {
            error: 'VARIANT_REQUIRED',
            message: `"${product.name}" tiene variantes; preguntale al usuario cuál.`,
            variants: variants.map((item) => item.label),
          };
        }
        variant = { id: found[0].id, label: found[0].label };
      }

      // 3. Warehouse — named one, or the main/only active warehouse.
      const warehouses = (await warehousesService.findAll(context)).filter(
        (item) => item.is_active,
      );
      const warehouseQuery = asOptionalString(args, 'warehouse', 100);
      let warehouseMatches = warehouseQuery
        ? warehouses.filter((item) =>
            normalize(item.name).includes(normalize(warehouseQuery)),
          )
        : warehouses.length === 1
          ? warehouses
          : warehouses.filter((item) => item.is_main);
      if (warehouseMatches.length > 1 && warehouseQuery) {
        const exactWarehouse = warehouseMatches.filter(
          (item) => normalize(item.name) === normalize(warehouseQuery),
        );
        if (exactWarehouse.length === 1) warehouseMatches = exactWarehouse;
      }
      if (warehouseMatches.length !== 1) {
        return {
          error: 'WAREHOUSE_REQUIRED',
          message:
            'No pude determinar el depósito; preguntale al usuario cuál.',
          warehouses: warehouses.map((item) => item.name),
        };
      }
      const warehouse = warehouseMatches[0];

      // 4. Current quantity for that exact position (0 if it was never stocked).
      const positions = await stockService.findAll(context, {
        productId: product.id,
        warehouseId: warehouse.id,
        ...(variant ? { variantId: variant.id } : {}),
      });
      const position = positions.find(
        (row) => (row.product_variant?.id ?? null) === (variant?.id ?? null),
      );
      const currentQuantity = round3(
        position ? position.quantity.toNumber() : 0,
      );

      // 5. Translate the operation into a movement.
      const delta =
        operation === 'add'
          ? quantity
          : operation === 'remove'
            ? -quantity
            : round3(quantity - currentQuantity);
      if (delta === 0) {
        return {
          error: 'NO_CHANGE',
          message: `El stock de "${product.name}" ya es ${currentQuantity}; no hay nada que ajustar.`,
        };
      }
      const resultingQuantity = round3(currentQuantity + delta);
      if (resultingQuantity < 0) {
        return {
          error: 'INSUFFICIENT_STOCK',
          message: `Solo hay ${currentQuantity} ${product.unit} de "${product.name}" en ${warehouse.name}; no se pueden descontar ${quantity}.`,
        };
      }

      const reasonText =
        asOptionalString(args, 'reason', 150) ?? DEFAULT_REASON;
      const reason = `${reasonText.length >= 3 ? reasonText : DEFAULT_REASON}${AI_REASON_SUFFIX}`;

      const proposal: StockAdjustmentProposal = {
        id: randomUUID(),
        kind: STOCK_ADJUSTMENT_PROPOSAL_KIND,
        productId: product.id,
        productName: product.name,
        sku: product.code,
        variantId: variant?.id ?? null,
        variantLabel: variant?.label ?? null,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        unit: product.unit,
        currentQuantity,
        movementType: delta > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
        quantity: Math.abs(delta),
        resultingQuantity,
        reason,
      };

      return {
        proposal,
        note: 'Propuesta lista. NO se aplicó todavía: el usuario debe confirmarla con el botón "Confirmar" que aparece debajo de tu respuesta.',
      };
    },
  };
}
