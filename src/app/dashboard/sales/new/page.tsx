'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Plus, Trash2 } from 'lucide-react';

import { BarcodeCameraDialog } from '@/components/barcode';
import { LoadingState, ProductImage, ProductPickerRow } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useBarcodeEntry } from '@/hooks/use-barcode-entry';
import { formatQuantity } from '@/lib/format';
import { addProductToDraft, type DraftItem } from '@/lib/sales/draft-items';
import { ApiError } from '@/services/api';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import {
  clientsService,
  type Client,
} from '@/services/commercial/clients.service';
import { salesService } from '@/services/commercial/sales.service';
import {
  productsService,
  type Product,
} from '@/services/catalog/products.service';
import {
  warehousesService,
  type Warehouse,
} from '@/services/inventory/warehouses.service';

export default function NewSalePage() {
  const router = useRouter();
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [clientId, setClientId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const productSearchRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      branchesService.list(),
      warehousesService.list(),
      clientsService.list(),
      productsService.list({ isActive: true, limit: 100 }),
    ])
      .then(([branchRows, warehouseRows, clientRows, productPage]) => {
        if (!active) return;
        const activeBranches = branchRows.filter((row) => row.is_active);
        const activeWarehouses = warehouseRows.filter((row) => row.is_active);
        setBranches(activeBranches);
        setWarehouses(activeWarehouses);
        // Preselect the usual context (main branch that has a warehouse, and
        // its main warehouse) so a cashier can start scanning right away.
        const withWarehouse = activeBranches.filter((branch) =>
          activeWarehouses.some((warehouse) => warehouse.branch_id === branch.id),
        );
        const defaultBranch =
          withWarehouse.find((branch) => branch.is_main) ?? withWarehouse[0];
        if (defaultBranch) {
          const branchWarehouses = activeWarehouses.filter(
            (warehouse) => warehouse.branch_id === defaultBranch.id,
          );
          const defaultWarehouse =
            branchWarehouses.find((warehouse) => warehouse.is_main) ??
            branchWarehouses[0];
          setBranchId(defaultBranch.id);
          setWarehouseId(defaultWarehouse?.id ?? '');
        }
        setClients(clientRows.filter((row) => row.is_active));
        setProducts(productPage.items.filter((row) => row.is_active));
      })
      .catch((reason: unknown) => setError(message(reason)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const availableWarehouses = warehouses.filter(
    (warehouse) => warehouse.branch_id === branchId,
  );
  const matchingProducts = useMemo(() => {
    const term = productSearch.trim().toLocaleLowerCase('es');
    if (!term) return products.slice(0, 20);
    return products
      .filter((product) =>
        `${product.name} ${product.code} ${product.barcode ?? ''}`
          .toLocaleLowerCase('es')
          .includes(term),
      )
      .slice(0, 20);
  }, [productSearch, products]);

  const totals = useMemo(() => {
    let net = 0;
    let tax = 0;
    for (const item of items) {
      const product = products.find((row) => row.id === item.productId);
      if (!product) continue;
      const quantity = Number(item.quantity) || 0;
      const discount = Math.min(Math.max(Number(item.discountPercent) || 0, 0), 100);
      const lineNet = Number(product.sale_price) * quantity * (1 - discount / 100);
      net += lineNet;
      tax += lineNet * (Number(product.tax_rate) / 100);
    }
    return { net, tax, total: net + tax };
  }, [items, products]);

  function addProduct(product: Product) {
    setItems((current) => addProductToDraft(current, product.id));
    setProductSearch('');
  }

  async function resolveBarcode(barcode: string) {
    // Barcode always resolves via the backend exact-match lookup, never via
    // the local `products` filter: that list is capped to the first 100
    // active products and matches by substring, so it can miss or mismatch
    // products in larger catalogs.
    const product = await productsService.findByBarcode(barcode);
    setProducts((current) =>
      current.some((row) => row.id === product.id) ? current : [...current, product],
    );
    addProduct(product);
  }

  const barcodeEntry = useBarcodeEntry({
    value: productSearch,
    onScan: resolveBarcode,
    onError: () =>
      setBarcodeError('No se encontró un producto con este código de barras.'),
    inputRef: productSearchRef,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (items.length === 0) {
      setError('Agregá al menos un producto.');
      return;
    }
    const missingVariant = items.find((item) => {
      const product = products.find((row) => row.id === item.productId);
      return product && product.product_variant.length > 0 && !item.variantId;
    });
    if (missingVariant) {
      setError('Elegí una variante para cada producto que la tenga.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const sale = await salesService.create({
        branchId,
        warehouseId,
        clientId: clientId || undefined,
        notes: notes || undefined,
        items: items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          quantity: Number(item.quantity),
          discountPercent: Number(item.discountPercent),
        })),
      });
      router.push(`/dashboard/sales/${sale.id}`);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Preparando venta" />;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-5 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nueva venta</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Buscá o escaneá productos, revisá el total y guardá la venta para confirmarla y cobrarla.
        </p>
      </div>
      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}
      <form className="space-y-6" onSubmit={submit}>
        <Card>
          <CardHeader>
            <CardTitle>Contexto operativo</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Sucursal"
              value={branchId}
              onChange={(value) => {
                setBranchId(value);
                setWarehouseId('');
              }}
              options={branches.map((row) => ({
                value: row.id,
                label: row.name,
              }))}
            />
            <Select
              label="Depósito"
              value={warehouseId}
              onChange={setWarehouseId}
              options={availableWarehouses.map((row) => ({
                value: row.id,
                label: row.name,
              }))}
            />
            <Select
              label="Cliente"
              value={clientId}
              onChange={setClientId}
              required={false}
              placeholder="Consumidor final"
              options={clients.map((row) => ({
                value: row.id,
                label:
                  row.business_name ??
                  [row.first_name, row.last_name].filter(Boolean).join(' '),
              }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Productos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                ref={productSearchRef}
                placeholder="Buscar por nombre, SKU o escanear código"
                value={productSearch}
                onChange={(event) => {
                  setProductSearch(event.target.value);
                  setBarcodeError(null);
                }}
                onKeyDown={(event) => {
                  setBarcodeError(null);
                  barcodeEntry.onKeyDown(event);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Escanear con cámara"
                onClick={() => setCameraOpen(true)}
              >
                <Camera className="size-4" aria-hidden />
              </Button>
            </div>
            {barcodeError ? (
              <p className="text-sm text-destructive">{barcodeError}</p>
            ) : null}
            <BarcodeCameraDialog
              open={cameraOpen}
              onOpenChange={setCameraOpen}
              onDetected={(value) => {
                setBarcodeError(null);
                resolveBarcode(value).catch(() =>
                  setBarcodeError(
                    'No se encontró un producto con este código de barras.',
                  ),
                );
              }}
            />
            {productSearch ? (
              <div className="max-h-52 overflow-y-auto rounded-lg border">
                {matchingProducts.map((product) => (
                  <button
                    type="button"
                    key={product.id}
                    className="flex w-full items-center border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-muted"
                    onClick={() => addProduct(product)}
                  >
                    <ProductPickerRow
                      imageUrl={product.image_url}
                      name={product.name}
                      code={product.code}
                      barcode={product.barcode}
                      meta={
                        product.tracks_stock
                          ? `${currency(product.sale_price)} · Stock ${formatQuantity(product.total_stock, product.unit)}`
                          : currency(product.sale_price)
                      }
                    />
                  </button>
                ))}
              </div>
            ) : null}
            <div className="space-y-2">
              {items.map((item) => {
                const product = products.find(
                  (row) => row.id === item.productId,
                )!;
                return (
                  <div
                    key={`${item.productId}:${item.variantId ?? ''}`}
                    className="grid items-end gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_140px_120px_120px_auto]"
                  >
                    <div className="flex items-center gap-2">
                      <ProductImage
                        src={product.image_url}
                        alt={product.name}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {product.code} · {currency(product.sale_price)}
                        </p>
                      </div>
                    </div>
                    {product.product_variant.length > 0 ? (
                      <Field label="Variante">
                        <select
                          required
                          className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm"
                          value={item.variantId ?? ''}
                          onChange={(event) =>
                            setItems((current) =>
                              current.map((row) =>
                                row === item
                                  ? { ...row, variantId: event.target.value || undefined }
                                  : row,
                              ),
                            )
                          }
                        >
                          <option value="">Elegir</option>
                          {product.product_variant.map((variant) => (
                            <option key={variant.id} value={variant.id}>
                              {variant.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ) : null}
                    <Field label="Cantidad">
                      <Input
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={item.quantity}
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((row) =>
                              row === item
                                ? { ...row, quantity: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Field label="Descuento %">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={item.discountPercent}
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((row) =>
                              row === item
                                ? {
                                    ...row,
                                    discountPercent: event.target.value,
                                  }
                                : row,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${product.name}`}
                      onClick={() =>
                        setItems((current) =>
                          current.filter((row) => row !== item),
                        )
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
            <Field label="Observaciones">
              <Input
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
          </CardContent>
        </Card>
        {items.length > 0 ? (
          <Card>
            <CardContent className="space-y-1.5 pt-5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{currency(String(totals.net))}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Impuestos (IVA)</span>
                <span>{currency(String(totals.tax))}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Total</span>
                <span>{currency(String(totals.total))}</span>
              </div>
            </CardContent>
          </Card>
        ) : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={saving || !branchId || !warehouseId}
          >
            <Plus className="size-4" />
            {saving ? 'Guardando' : 'Guardar borrador'}
          </Button>
        </div>
      </form>
    </main>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  required = true,
  placeholder = 'Seleccionar',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      <select
        required={required}
        className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}

function currency(value: string) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  }).format(Number(value));
}

function message(reason: unknown) {
  return reason instanceof ApiError
    ? reason.message
    : reason instanceof Error
      ? reason.message
      : 'No se pudo completar la venta.';
}
