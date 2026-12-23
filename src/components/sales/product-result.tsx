import { ProductPickerRow } from '@/components/pampa-ui';
import { formatQuantity } from '@/lib/format';
import type { DraftItem } from '@/lib/sales/draft-items';
import type { Product } from '@/services/catalog/products.service';

/**
 * Search result of the sale screen. Products with colors or types show one
 * button per option, so the right one goes to the cart in a single tap.
 */
export function ProductResult({
  product,
  warehouseId,
  items,
  price,
  onAdd,
}: {
  product: Product;
  warehouseId: string;
  items: DraftItem[];
  price: string;
  onAdd: (variantId?: string) => void;
}) {
  const inCart = (variantId?: string) =>
    items
      .filter(
        (item) =>
          item.productId === product.id && item.variantId === variantId,
      )
      .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

  const rows = (product.stock ?? []).filter(
    (row) => !warehouseId || row.warehouse_id === warehouseId,
  );
  const total = rows.reduce((sum, row) => sum + Number(row.quantity), 0);
  // A product-level balance is shared: a per-option figure would mislead.
  const splitStock =
    product.tracks_stock &&
    rows.some((row) => row.variant_id) &&
    !rows.some((row) => !row.variant_id && Number(row.quantity) > 0);
  const variantStock = (variantId: string) =>
    rows
      .filter((row) => row.variant_id === variantId)
      .reduce((sum, row) => sum + Number(row.quantity), 0);

  const summary = (
    <ProductPickerRow
      imageUrl={product.image_url}
      name={product.name}
      code={product.code}
      barcode={product.barcode}
      meta={
        product.tracks_stock
          ? `${price} · Stock ${formatQuantity(String(total), product.unit)}`
          : price
      }
    />
  );

  if (product.product_variant.length === 0) {
    const quantity = inCart();
    return (
      <button
        type="button"
        className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-muted"
        onClick={() => onAdd()}
      >
        <div className="min-w-0 flex-1">{summary}</div>
        {quantity > 0 ? <InCart quantity={quantity} /> : null}
      </button>
    );
  }

  return (
    <div className="space-y-2 border-b px-3 py-2 text-sm last:border-0">
      {summary}
      <div className="flex flex-wrap gap-1.5 pl-10">
        {product.product_variant.map((variant) => {
          const stock = variantStock(variant.id);
          const quantity = inCart(variant.id);
          return (
            <button
              type="button"
              key={variant.id}
              aria-label={`Agregar ${product.name} ${variant.label}`}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted ${
                splitStock && stock <= 0 ? 'opacity-50' : ''
              }`}
              onClick={() => onAdd(variant.id)}
            >
              {variant.label}
              {splitStock ? (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {stock}
                </span>
              ) : null}
              {quantity > 0 ? <InCart quantity={quantity} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function InCart({ quantity }: { quantity: number }) {
  return (
    <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
      ×{quantity}
    </span>
  );
}
