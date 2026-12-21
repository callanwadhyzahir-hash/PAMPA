'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, Camera, CheckCircle2, Minus, Plus, Trash2 } from 'lucide-react';

import { BarcodeCameraDialog } from '@/components/barcode';
import { LoadingState, ProductImage, ProductPickerRow } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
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
import { paymentsService, salesService } from '@/services/commercial/sales.service';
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
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [done, setDone] = useState<{
    id: string;
    number: string;
    total: string;
    paid: boolean;
    failed?: boolean;
  } | null>(null);
  const { user } = useAuthSession();
  const canCollect = user?.permissions.includes('payments.create') ?? false;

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

  async function resolveBarcode(term: string) {
    // Barcode always resolves via the backend exact-match lookup first: the
    // local `products` list is capped to the first 100 active products and
    // matches by substring, so it can miss or mismatch in larger catalogs.
    try {
      const product = await productsService.findByBarcode(term);
      setProducts((current) =>
        current.some((row) => row.id === product.id) ? current : [...current, product],
      );
      addProduct(product);
    } catch (reason) {
      // Typed a name/SKU and pressed Enter: take the first visible match.
      const [first] = matchingProducts;
      if (!first) throw reason;
      addProduct(first);
    }
  }

  const barcodeEntry = useBarcodeEntry({
    value: productSearch,
    onScan: resolveBarcode,
    onError: () =>
      setBarcodeError('No se encontró un producto con ese código o nombre.'),
    inputRef: productSearchRef,
  });

  function validate(): string | null {
    if (items.length === 0) return 'Agregá al menos un producto.';
    const missingVariant = items.find((item) => {
      const product = products.find((row) => row.id === item.productId);
      return product && product.product_variant.length > 0 && !item.variantId;
    });
    if (missingVariant) return 'Elegí una variante para cada producto que la tenga.';
    if (!branchId || !warehouseId) return 'Elegí sucursal y depósito.';
    return null;
  }

  function createSale() {
    return salesService.create({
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
  }

  function resetForNextSale() {
    setItems([]);
    setNotes('');
    setClientId('');
    setProductSearch('');
    productSearchRef.current?.focus();
  }

  async function saveDraft() {
    const problem = validate();
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    try {
      const sale = await createSale();
      router.push(`/dashboard/sales/${sale.id}`);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  }

  /** One click: create, confirm and (when allowed) collect the full total. */
  async function charge(event?: FormEvent) {
    event?.preventDefault();
    const problem = validate();
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    setDone(null);
    let saleId: string | null = null;
    let saleNumber = '';
    try {
      const draft = await createSale();
      saleId = draft.id;
      saleNumber = draft.sale_number;
      const confirmed = await salesService.confirm(draft.id);
      if (canCollect) {
        await paymentsService.create(draft.id, {
          items: [{ method: paymentMethod, amount: Number(confirmed.total) }],
        });
      }
      setDone({
        id: draft.id,
        number: saleNumber,
        total: confirmed.total,
        paid: canCollect,
      });
      resetForNextSale();
    } catch (reason) {
      if (saleId) {
        // The sale exists already: don't let the cashier create it twice.
        resetForNextSale();
        setError(
          `La venta ${saleLabel(saleNumber)} quedó guardada pero no se pudo terminar el cobro (${message(reason)}). Terminala desde el detalle.`,
        );
        setDone({ id: saleId, number: saleNumber, total: '0', paid: false, failed: true });
      } else {
        setError(message(reason));
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Preparando venta" />;

  const needsContextChoice =
    branches.length > 1 || availableWarehouses.length > 1 || !warehouseId;
  const branchName = branches.find((row) => row.id === branchId)?.name;
  const warehouseName = warehouses.find((row) => row.id === warehouseId)?.name;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-5 pb-32 sm:p-8 sm:pb-32">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nueva venta</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Escaneá o buscá productos y cobrá en un clic.
          </p>
        </div>
        {!needsContextChoice ? (
          <p className="text-xs text-muted-foreground">
            {branchName} · {warehouseName}
          </p>
        ) : null}
      </div>
      {done && !done.failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success-bg p-3 text-sm">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-success" aria-hidden />
            Venta {saleLabel(done.number)}{' '}
            {done.paid ? `cobrada por ${currency(done.total)}` : 'confirmada, falta registrar el pago'}
          </span>
          <Link
            href={`/dashboard/sales/${done.id}`}
            className="font-medium text-primary hover:underline"
          >
            Ver / imprimir
          </Link>
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
          {done?.failed ? (
            <>
              {' '}
              <Link href={`/dashboard/sales/${done.id}`} className="font-medium underline">
                Abrir venta
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
      <form className="space-y-5" onSubmit={charge}>
        <Card>
          <CardContent className="space-y-4 pt-5">
            <div className="flex gap-2">
              <Input
                ref={productSearchRef}
                autoFocus
                className="h-11 text-base"
                placeholder="Escaneá el código o escribí nombre / SKU y Enter"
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
                className="size-11"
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
              <div className="max-h-60 overflow-y-auto rounded-lg border">
                {matchingProducts.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">
                    Sin coincidencias.
                  </p>
                ) : null}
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
            {items.length === 0 && !productSearch ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Todavía no agregaste productos.
              </p>
            ) : null}
            <div className="space-y-2">
              {items.map((item) => {
                const product = products.find(
                  (row) => row.id === item.productId,
                )!;
                const update = (patch: Partial<DraftItem>) =>
                  setItems((current) =>
                    current.map((row) => (row === item ? { ...row, ...patch } : row)),
                  );
                const quantity = Number(item.quantity) || 0;
                return (
                  <div
                    key={`${item.productId}:${item.variantId ?? ''}`}
                    className="grid items-end gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_auto_100px_auto]"
                  >
                    <div className="flex items-center gap-2">
                      <ProductImage
                        src={product.image_url}
                        alt={product.name}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {product.code} · {currency(product.sale_price)}
                        </p>
                        {product.product_variant.length > 0 ? (
                          <select
                            required
                            aria-label="Variante"
                            className="mt-1 h-8 w-full max-w-xs rounded-lg border bg-background px-2.5 text-sm"
                            value={item.variantId ?? ''}
                            onChange={(event) =>
                              update({ variantId: event.target.value || undefined })
                            }
                          >
                            <option value="">Elegir variante</option>
                            {product.product_variant.map((variant) => (
                              <option key={variant.id} value={variant.id}>
                                {variant.label}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                    </div>
                    <Field label="Cantidad">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Restar uno"
                          disabled={quantity <= 1}
                          onClick={() => update({ quantity: String(Math.max(1, quantity - 1)) })}
                        >
                          <Minus className="size-4" />
                        </Button>
                        <Input
                          type="number"
                          min="0.001"
                          step="0.001"
                          className="w-16 text-center"
                          value={item.quantity}
                          onChange={(event) => update({ quantity: event.target.value })}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Sumar uno"
                          onClick={() => update({ quantity: String(quantity + 1) })}
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                    </Field>
                    <Field label="Desc. %">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={item.discountPercent}
                        onChange={(event) => update({ discountPercent: event.target.value })}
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
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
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
            <Field label="Observaciones">
              <Input
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
            {needsContextChoice ? (
              <>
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
              </>
            ) : null}
          </CardContent>
        </Card>
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur lg:left-64">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex items-baseline gap-3">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-2xl font-semibold tabular-nums">
                {currency(String(totals.total))}
              </span>
              {totals.tax > 0 ? (
                <span className="text-xs text-muted-foreground">
                  IVA {currency(String(totals.tax))}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canCollect ? (
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Medio de pago">
                  {PAYMENT_METHODS.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      role="radio"
                      aria-checked={paymentMethod === option.value}
                      onClick={() => setPaymentMethod(option.value)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        paymentMethod === option.value
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'hover:bg-muted'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving || items.length === 0}
                onClick={() => void saveDraft()}
              >
                Borrador
              </Button>
              <Button
                type="submit"
                size="lg"
                disabled={saving || items.length === 0 || !branchId || !warehouseId}
              >
                <Banknote className="size-4" />
                {saving ? 'Procesando' : canCollect ? 'Cobrar' : 'Confirmar venta'}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </main>
  );
}

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'BANK_TRANSFER', label: 'Transferencia' },
  { value: 'DEBIT_CARD', label: 'Débito' },
  { value: 'CREDIT_CARD', label: 'Crédito' },
];

function saleLabel(number: string) {
  return `VTA-${String(number).padStart(8, '0')}`;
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
