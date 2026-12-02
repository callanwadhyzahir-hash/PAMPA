import type { StockService } from '../../../inventory/stock/stock.service';
import { STOCK_PERMISSIONS } from '../../../inventory/stock/stock.permissions';
import type { AiTool } from '../ai-tool';
import { asOptionalInt } from '../tool-args.util';

const DEFAULT_LIMIT = 20;

/**
 * Wraps StockService.findAll({ lowStock: true }) — the real "low stock" rule
 * (quantity <= minimum_quantity, per warehouse position) — plus the active
 * products with no stock at all (including ones never loaded into any
 * warehouse), which the dashboard also counts as "Sin stock".
 */
export function createLowStockProductsTool(stockService: StockService): AiTool {
  return {
    name: 'get_low_stock_products',
    description:
      'Lista posiciones de stock (producto + depósito) cuya cantidad actual está en o por debajo del mínimo configurado, y los productos activos sin stock (incluidos los que nunca tuvieron stock cargado).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          description: 'Máximo de resultados (1-50). Por defecto 20.',
        },
      },
    },
    permission: STOCK_PERMISSIONS.read,
    readOnly: true,
    handler: async (args, context) => {
      const limit = asOptionalInt(args, 'limit', {
        min: 1,
        max: 50,
        fallback: DEFAULT_LIMIT,
      });
      const [rows, withoutStock] = await Promise.all([
        stockService.findAll(context, { lowStock: true }),
        stockService.findProductsWithoutStock(context),
      ]);

      return {
        totalProductsWithoutStock: withoutStock.length,
        productsWithoutStock: withoutStock.slice(0, limit).map((product) => ({
          productName: product.name,
          sku: product.code,
          unit: product.unit,
          neverLoaded: !product.hasStockRecord,
        })),
        totalLowStockPositions: rows.length,
        positions: rows.slice(0, limit).map((row) => ({
          productName: row.product.name,
          sku: row.product.code,
          warehouseName: row.warehouse.name,
          quantity: row.quantity.toNumber(),
          minimumQuantity: row.minimum_quantity.toNumber(),
          unit: row.product.unit,
        })),
      };
    },
  };
}
