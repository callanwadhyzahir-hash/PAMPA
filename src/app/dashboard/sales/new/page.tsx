'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Banknote,
  Camera,
  CheckCircle2,
  Minus,
  PackagePlus,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';

import { BarcodeCameraDialog } from '@/components/barcode';
import { LoadingState, ProductImage } from '@/components/pampa-ui';
import { CaseModelPicker } from '@/components/products/case-model-picker';
import { ProductResult } from '@/components/sales/product-result';
import { RecentSales } from '@/components/sales/recent-sales';
import { TemperedGlassPicker } from '@/components/sales/tempered-glass-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { useBarcodeEntry } from '@/hooks/use-barcode-entry';
import {
  UNLISTED_CODE,
  addCustomItem,
  customItemProblem,
  customTotalLine,
  type CustomItem,
} from '@/lib/sales/custom-items';
import {
  addProductToDraft,
  draftTotals,
  draftUnitPrice,
  priceDifferencePercent,
  withDiscount,
  withUnitPrice,
  type DraftItem,
} from '@/lib/sales/draft-items';
import { ApiError } from '@/services/api';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import {
  clientsService,
  type Client,
} from '@/services/commercial/clients.service';
import {
  paymentsService,
  salesService,
  type Sale,
} from '@/services/commercial/sales.service';
import {
  productsService,
  type CaseFilter,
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
  // Products of the cart; search results come from the API on every search.
  const [products, setProducts] = useState<Product[]>([]);
  const [results, setResults] = useState<Product[] | null>(null);
  const [caseFilter, setCaseFilter] = useState<CaseFilter | null>(null);
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [clientId, setClientId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const productSearchRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  // Charged without being loaded in the catalog: name and price by hand.
  const [customItems, setCustomItems] = useState<CustomItem[]>([]);
  const nextCustomKey = useRef(1);
  const [glassOpen, setGlassOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [creditSurcharge, setCreditSurcharge] = useState(DEFAULT_CREDIT_SURCHARGE);
  // Bumped after each sale so the recent sales list reloads.
  const [salesVersion, setSalesVersion] = useState(0);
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
    // The percentage last used on this device is kept for the next sales.
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(CREDIT_SURCHARGE_KEY);
      if (saved !== null) setCreditSurcharge(saved);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      branchesService.list(),
      warehousesService.list(),
      clientsService.list(),
    ])
      .then(([branchRows, warehouseRows, clientRows]) => {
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
  const searchTerm = productSearch.trim();
  const searching = Boolean(searchTerm || caseFilter);

  useEffect(() => {
    if (!searchTerm && !caseFilter) return;
    let active = true;
    // The pause lets a barcode scanner finish typing the whole code.
    const timer = window.setTimeout(() => {
      productsService
        .list({
          search: searchTerm || undefined,
          caseFilter: caseFilter ?? undefined,
          isActive: true,
          limit: SEARCH_LIMIT,
        })
        .then((page) => active && setResults(page.items))
        .catch((reason: unknown) => active && setError(message(reason)));
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // salesVersion: the stock shown changes after each sale.
  }, [searchTerm, caseFilter, salesVersion]);

  const surchargePercent =
    canCollect && paymentMethod === 'CREDIT_CARD'
      ? Math.min(Math.max(Number(creditSurcharge) || 0, 0), 100)
      : 0;
  const cartEmpty = items.length === 0 && customItems.length === 0;
  const totals = useMemo(
    () =>
      draftTotals(
        [
          ...items.flatMap((item) => {
            const product = products.find((row) => row.id === item.productId);
            return product
              ? [
                  {
                    item,
                    listPrice: Number(product.sale_price),
                    taxRate: Number(product.tax_rate),
                  },
                ]
              : [];
          }),
          ...customItems.map(customTotalLine),
        ],
        surchargePercent,
      ),
    [items, customItems, products, surchargePercent],
  );

  function addProduct(product: Product, variantId?: string) {
    setProducts((current) =>
      current.some((row) => row.id === product.id)
        ? current
        : [...current, product],
    );
    setItems((current) => addProductToDraft(current, product.id, variantId));
    setProductSearch('');
  }

  /** Something the shop sells but has not loaded: no stock to discount. */
  function addCustom(name = '', unitPrice = '') {
    const key = nextCustomKey.current++;
    setCustomItems((current) =>
      addCustomItem(current, { key, name, quantity: '1', unitPrice }),
    );
    setProductSearch('');
    setBarcodeError(null);
  }

  async function resolveBarcode(term: string) {
    // An exact barcode always wins over a text match.
    try {
      addProduct(await productsService.findByBarcode(term));
    } catch (reason) {
      // Typed a name/SKU and pressed Enter: take the best match.
      const page = await productsService.list({
        search: term,
        caseFilter: caseFilter ?? undefined,
        isActive: true,
        limit: 1,
      });
      if (!page.items[0]) throw reason;
      addProduct(page.items[0]);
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
    if (cartEmpty) return 'Agregá al menos un producto.';
    const missingVariant = items.find((item) => {
      const product = products.find((row) => row.id === item.productId);
      return product && product.product_variant.length > 0 && !item.variantId;
    });
    if (missingVariant) return 'Elegí una variante para cada producto que la tenga.';
    if (
      items.some(
        (item) => item.unitPrice !== undefined && !(Number(item.unitPrice) > 0),
      )
    ) {
      return 'El precio de cada producto tiene que ser mayor que cero.';
    }
    for (const item of customItems) {
      const problem = customItemProblem(item);
      if (problem) return problem;
    }
    if (!branchId || !warehouseId) return 'Elegí sucursal y depósito.';
    return null;
  }

  function createSale() {
    return salesService.create({
      branchId,
      warehouseId,
      clientId: clientId || undefined,
      notes: notes || undefined,
      ...(surchargePercent > 0 ? { surchargePercent } : {}),
      items: [
        ...items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          quantity: Number(item.quantity),
          ...(item.unitPrice !== undefined
            ? { unitPrice: Number(item.unitPrice) }
            : { discountPercent: Number(item.discountPercent) }),
        })),
        ...customItems.map((item) => ({
          customName: item.name.trim(),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
        })),
      ],
    });
  }

  /** Fetches the products of a sale being undone, to ring it up again. */
  async function prepareCorrection(sale: Sale) {
    const lines = sale.sale_item.filter(
      (item) => !item.product_code.startsWith('PAMPA-'),
    );
    const unlisted = sale.sale_item.filter(
      (item) => item.product_code === UNLISTED_CODE,
    );
    const missing = [...new Set(lines.map((item) => item.product_id))].filter(
      (id) => !products.some((product) => product.id === id),
    );
    const fetched = await Promise.all(
      missing.map((id) => productsService.get(id)),
    );
    return () => {
      setProducts((current) => [
        ...current,
        ...fetched.filter((product) => !current.some((row) => row.id === product.id)),
      ]);
      setItems(
        lines.map((item) => ({
          productId: item.product_id,
          ...(item.variant_id ? { variantId: item.variant_id } : {}),
          quantity: String(Number(item.quantity)),
          discountPercent: String(Number(item.discount_percent)),
          ...(item.manual_price
            ? {
                unitPrice: String(
                  Number(
                    (Number(item.subtotal) / Number(item.quantity)).toFixed(2),
                  ),
                ),
              }
            : {}),
        })),
      );
      setCustomItems(
        unlisted.map((item) => ({
          key: nextCustomKey.current++,
          name: item.product_name,
          quantity: String(Number(item.quantity)),
          unitPrice: String(Number(item.unit_price)),
        })),
      );
      setBranchId(sale.branch_id);
      setWarehouseId(sale.warehouse_id);
      setClientId(sale.client_id ?? '');
      setDone(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }

  function resetForNextSale() {
    setItems([]);
    setCustomItems([]);
    setGlassOpen(false);
    setNotes('');
    setClientId('');
    setProductSearch('');
    // Back to cash: the next customer must not inherit the card surcharge.
    setPaymentMethod('CASH');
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
      setSalesVersion((version) => version + 1);
    }
  }

  if (loading) return <LoadingState label="Preparando venta" />;

  const needsContextChoice =
    branches.length > 1 || availableWarehouses.length > 1 || !warehouseId;
  const branchName = branches.find((row) => row.id === branchId)?.name;
  const warehouseName = warehouses.find((row) => row.id === warehouseId)?.name;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-5 sm:p-8">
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
                placeholder="Escaneá el código o escribí modelo, color, nombre o SKU"
                value={productSearch}
                onChange={(event) => {
                  setProductSearch(event.target.value);
                  if (!searching) setResults(null);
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
            <CaseModelPicker
              value={caseFilter}
              onChange={(next) => {
                setCaseFilter(next);
                setResults(null);
              }}
              refreshKey={salesVersion}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={glassOpen ? 'default' : 'outline'}
                aria-expanded={glassOpen}
                onClick={() => setGlassOpen((open) => !open)}
              >
                <Smartphone className="size-4" aria-hidden />
                Vidrios templados
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => addCustom()}
              >
                <PackagePlus className="size-4" aria-hidden />
                Producto sin cargar
              </Button>
            </div>
            {glassOpen ? (
              <TemperedGlassPicker
                warehouseId={warehouseId}
                items={items}
                formatPrice={currency}
                onAddProduct={addProduct}
                onAddCustom={addCustom}
                refreshKey={salesVersion}
              />
            ) : null}
            {searching ? (
              <div className="max-h-[28rem] overflow-y-auto rounded-lg border">
                {results === null ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">
                    Buscando…
                  </p>
                ) : results.length === 0 ? (
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                    Sin coincidencias.
                    {searchTerm ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addCustom(searchTerm.slice(0, 200))}
                      >
                        <Plus className="size-4" aria-hidden />
                        Cobrar «{searchTerm}» sin cargarlo
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  results.map((product) => (
                    <ProductResult
                      key={product.id}
                      product={product}
                      warehouseId={warehouseId}
                      items={items}
                      price={currency(product.sale_price)}
                      onAdd={(variantId) => addProduct(product, variantId)}
                    />
                  ))
                )}
                {results?.length === SEARCH_LIMIT ? (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    Hay más resultados: elegí el modelo o escribí otra palabra.
                  </p>
                ) : null}
              </div>
            ) : null}
            {cartEmpty && !searching ? (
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
                const listPrice = Number(product.sale_price);
                const unitPrice = draftUnitPrice(item, listPrice);
                const difference = priceDifferencePercent(unitPrice, listPrice);
                return (
                  <div
                    key={`${item.productId}:${item.variantId ?? ''}`}
                    className="grid grid-cols-2 items-end gap-3 rounded-xl border p-3 md:grid-cols-[1fr_auto_120px_90px_auto]"
                  >
                    <div className="col-span-2 flex items-center gap-2 md:col-span-1">
                      <ProductImage
                        src={product.image_url}
                        alt={product.name}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {product.code} ·{' '}
                          {difference === 0 ? (
                            currency(product.sale_price)
                          ) : (
                            <>
                              <s>{currency(product.sale_price)}</s>{' '}
                              <span
                                className={`font-semibold ${difference > 0 ? 'text-success' : 'text-foreground'}`}
                              >
                                {currency(String(unitPrice))} (
                                {difference > 0
                                  ? `${percent(difference)} de descuento`
                                  : `${percent(-difference)} más`}
                                )
                              </span>
                            </>
                          )}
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
                    <Field label="Precio">
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        required
                        value={item.unitPrice ?? String(unitPrice)}
                        onChange={(event) =>
                          update(withUnitPrice(item, event.target.value, listPrice))
                        }
                      />
                    </Field>
                    <Field label="Desc. %">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={item.discountPercent}
                        onChange={(event) => update(withDiscount(item, event.target.value))}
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
              {customItems.map((item) => {
                const update = (patch: Partial<CustomItem>) =>
                  setCustomItems((current) =>
                    current.map((row) =>
                      row.key === item.key ? { ...row, ...patch } : row,
                    ),
                  );
                const quantity = Number(item.quantity) || 0;
                return (
                  <div
                    key={`custom:${item.key}`}
                    className="grid grid-cols-2 items-end gap-3 rounded-xl border border-dashed p-3 md:grid-cols-[1fr_auto_120px_auto]"
                  >
                    <div className="col-span-2 md:col-span-1">
                      <Field label="Producto sin cargar (no descuenta stock)">
                        <Input
                          required
                          autoFocus={!item.name}
                          maxLength={200}
                          placeholder="Ej.: Cargador 20W"
                          value={item.name}
                          onChange={(event) =>
                            update({ name: event.target.value })
                          }
                        />
                      </Field>
                    </div>
                    <Field label="Cantidad">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Restar uno"
                          disabled={quantity <= 1}
                          onClick={() =>
                            update({ quantity: String(Math.max(1, quantity - 1)) })
                          }
                        >
                          <Minus className="size-4" />
                        </Button>
                        <Input
                          type="number"
                          min="0.001"
                          step="0.001"
                          className="w-16 text-center"
                          value={item.quantity}
                          onChange={(event) =>
                            update({ quantity: event.target.value })
                          }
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
                    <Field label="Precio">
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        required
                        autoFocus={Boolean(item.name) && !item.unitPrice}
                        value={item.unitPrice}
                        onChange={(event) =>
                          update({ unitPrice: event.target.value })
                        }
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${item.name || 'producto sin cargar'}`}
                      onClick={() =>
                        setCustomItems((current) =>
                          current.filter((row) => row.key !== item.key),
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
        {/* Sticky, not fixed: the form's entrance animation traps fixed children. */}
        <div className="sticky bottom-2 z-20 rounded-2xl border border-border bg-background/95 shadow-md backdrop-blur">
          <div className="flex w-full flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between sm:px-5">
            <div className="flex items-baseline gap-3">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-2xl font-semibold tabular-nums">
                {currency(String(totals.total))}
              </span>
              {totals.tax > 0 || totals.surcharge > 0 ? (
                <span className="text-xs text-muted-foreground">
                  {[
                    totals.tax > 0 ? `IVA ${currency(String(totals.tax))}` : null,
                    totals.surcharge > 0
                      ? `Recargo ${currency(String(totals.surcharge))}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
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
              {canCollect && paymentMethod === 'CREDIT_CARD' ? (
                <label className="flex items-center gap-1.5 text-xs font-medium">
                  Recargo %
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="0.01"
                    className="h-8 w-20"
                    value={creditSurcharge}
                    onChange={(event) => {
                      setCreditSurcharge(event.target.value);
                      window.localStorage.setItem(
                        CREDIT_SURCHARGE_KEY,
                        event.target.value,
                      );
                    }}
                  />
                </label>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving || cartEmpty}
                onClick={() => void saveDraft()}
              >
                Borrador
              </Button>
              <Button
                type="submit"
                size="lg"
                disabled={saving || cartEmpty || !branchId || !warehouseId}
              >
                <Banknote className="size-4" />
                {saving ? 'Procesando' : canCollect ? 'Cobrar' : 'Confirmar venta'}
              </Button>
            </div>
          </div>
        </div>
      </form>
      <RecentSales
        refreshKey={salesVersion}
        paymentMethods={PAYMENT_METHODS}
        cartEmpty={cartEmpty}
        prepareCorrection={prepareCorrection}
      />
    </main>
  );
}

const SEARCH_LIMIT = 50;
const DEFAULT_CREDIT_SURCHARGE = '15';
const CREDIT_SURCHARGE_KEY = 'pampa.pos.creditSurcharge';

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

function percent(value: number) {
  return `${value.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%`;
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
