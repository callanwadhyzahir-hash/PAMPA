'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  PackagePlus,
  Trash2,
  UserPlus,
} from 'lucide-react';

import { BarcodeCameraDialog } from '@/components/barcode';
import { ErrorState, LoadingState, ProductPickerRow } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { useBarcodeEntry } from '@/hooks/use-barcode-entry';
import { formatQuantity } from '@/lib/format';
import { draftTotals } from '@/lib/sales/draft-items';
import { saleBalance } from '@/lib/sales/sale-balance';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import {
  productsService,
  type Product,
} from '@/services/catalog/products.service';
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
  warehousesService,
  type Warehouse,
} from '@/services/inventory/warehouses.service';

/** Without `product` the line is something not loaded in the catalog yet. */
interface Line {
  key: number;
  product?: Product;
  variantId?: string;
  name: string;
  quantity: string;
  /** What the client pays us. */
  price: string;
  /** What the client is meant to resell it at. */
  resale: string;
  /** Units this order already took out of stock. */
  taken?: number;
}

const NEW_CLIENT = 'new';
const selectClass = 'h-8 w-full rounded-lg border bg-background px-2.5 text-sm';

const UNLISTED_CODE = 'PAMPA-SIN-CARGAR';
const columns = 'md:grid-cols-[minmax(0,1fr)_90px_130px_130px_110px_32px]';

const DEPOSIT_METHODS = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'BANK_TRANSFER', label: 'Transferencia' },
  { value: 'OTHER', label: 'Otro' },
];

/** Shelf price of a loaded product, tax included. */
const shelfPrice = (product: Product) =>
  String(
    Number(
      (
        Number(product.sale_price) *
        (1 + Number(product.tax_rate) / 100)
      ).toFixed(2),
    ),
  );

/** New wholesale sale, or changes to one that is not fully paid. */
export function WholesaleForm({ sale: order }: { sale?: Sale }) {
  const router = useRouter();
  const { user } = useAuthSession();
  const can = (permission: string) =>
    user?.permissions.includes(permission) ?? false;
  const canCollect = can('payments.create');
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [warehouseId, setWarehouseId] = useState(order?.warehouse_id ?? '');
  const [clientId, setClientId] = useState(order?.client_id ?? '');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<{ term: string; rows: Product[] }>({
    term: '',
    rows: [],
  });
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState(order?.notes ?? '');
  const [deposit, setDeposit] = useState('');
  const [depositMethod, setDepositMethod] = useState('CASH');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [done, setDone] = useState<{
    id: string;
    label: string;
    owed: number;
    warning?: string;
  } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);

  useEffect(() => {
    if (order) {
      const ids = [
        ...new Set(
          order.sale_item
            .filter((item) => item.product_code !== UNLISTED_CODE)
            .map((item) => item.product_id),
        ),
      ];
      Promise.all(ids.map((id) => productsService.get(id)))
        .then((products) =>
          setLines(
            order.sale_item.map((item) => ({
              key: nextKey.current++,
              product: products.find((row) => row.id === item.product_id),
              variantId: item.variant_id ?? undefined,
              name: item.product_name,
              quantity: String(Number(item.quantity)),
              price: String(
                Number(
                  (Number(item.subtotal) / Number(item.quantity)).toFixed(2),
                ),
              ),
              resale: item.resale_price
                ? String(Number(item.resale_price))
                : '',
              taken: Number(item.quantity),
            })),
          ),
        )
        // Without its lines, saving would empty the order: block the form.
        .catch((reason: unknown) => setLoadError(message(reason)))
        .finally(() => setLoading(false));
      return;
    }
    Promise.all([
      branchesService.list(),
      warehousesService.list(),
      clientsService.list(),
    ])
      .then(([branchRows, warehouseRows, clientRows]) => {
        const activeBranches = branchRows.filter((row) => row.is_active);
        const usable = warehouseRows.filter(
          (row) =>
            row.is_active &&
            activeBranches.some((branch) => branch.id === row.branch_id),
        );
        const mainBranch = activeBranches.find((branch) => branch.is_main);
        const preferred =
          usable.find(
            (row) => row.is_main && row.branch_id === mainBranch?.id,
          ) ??
          usable.find((row) => row.branch_id === mainBranch?.id) ??
          usable[0];
        setBranches(activeBranches);
        setWarehouses(usable);
        setWarehouseId(preferred?.id ?? '');
        setClients(clientRows.filter((row) => row.is_active));
      })
      .catch((reason: unknown) => setError(message(reason)))
      .finally(() => setLoading(false));
  }, [order]);

  const term = search.trim();
  useEffect(() => {
    if (!term) return;
    let active = true;
    const timer = window.setTimeout(() => {
      productsService
        .list({ search: term, isActive: true, limit: 20 })
        .then((page) => active && setResults({ term, rows: page.items }))
        .catch((reason: unknown) => active && setScanError(message(reason)));
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [term]);

  function addProduct(product: Product) {
    setLines((current) => {
      const same = current.find(
        (line) => line.product?.id === product.id && !line.variantId,
      );
      if (same) {
        return current.map((line) =>
          line === same
            ? { ...line, quantity: String((Number(line.quantity) || 0) + 1) }
            : line,
        );
      }
      return [
        ...current,
        {
          key: nextKey.current++,
          product,
          name: product.name,
          quantity: '1',
          price: '',
          resale: shelfPrice(product),
        },
      ];
    });
    setSearch('');
  }

  /** Something the shop sells but has not loaded: no stock to discount. */
  function addUnlisted(name = '') {
    setLines((current) => [
      ...current,
      { key: nextKey.current++, name, quantity: '1', price: '', resale: '' },
    ]);
    setSearch('');
  }

  async function resolveBarcode(value: string) {
    try {
      addProduct(await productsService.findByBarcode(value));
    } catch {
      const page = await productsService.list({
        search: value,
        isActive: true,
        limit: 1,
      });
      if (!page.items[0]) throw new Error('not found');
      addProduct(page.items[0]);
    }
  }

  const notFound = () =>
    setScanError(
      'No está cargado. Podés agregarlo igual como producto sin cargar.',
    );
  const barcodeEntry = useBarcodeEntry({
    value: search,
    onScan: resolveBarcode,
    onError: notFound,
    inputRef: searchRef,
  });

  const totals = draftTotals(
    lines.map((line) => ({
      item: {
        productId: line.product?.id ?? '',
        quantity: line.quantity,
        discountPercent: '0',
        unitPrice: line.price,
      },
      listPrice: Number(line.product?.sale_price ?? 0),
      taxRate: Number(line.product?.tax_rate ?? 0),
    })),
  );
  const alreadyPaid = order
    ? Number((Number(order.total) - saleBalance(order)).toFixed(2))
    : 0;
  const depositAmount = order
    ? alreadyPaid
    : canCollect
      ? Number(deposit) || 0
      : 0;
  const owed = Number((totals.total - depositAmount).toFixed(2));

  function validate(): string | null {
    if (!clientId) return 'Elegí el cliente que se lleva la mercadería.';
    if (clientId === NEW_CLIENT && !newName.trim()) {
      return 'Escribí el nombre del cliente nuevo.';
    }
    if (!warehouseId) return 'Elegí el depósito.';
    if (lines.length === 0) return 'Agregá al menos un producto.';
    for (const line of lines) {
      if (!line.name.trim()) return 'Escribí el nombre del producto sin cargar.';
      if (line.product?.product_variant.length && !line.variantId) {
        return `Elegí la variante de ${line.name}.`;
      }
      if (!(Number(line.quantity) > 0)) return `Revisá la cantidad de ${line.name}.`;
      if (!(Number(line.price) > 0)) return `Poné el precio mayorista de ${line.name}.`;
      if (line.resale && !(Number(line.resale) > 0)) {
        return `Revisá el precio de venta al público de ${line.name}.`;
      }
    }
    if (depositAmount < 0 || owed < 0) {
      return order
        ? `El cliente ya pagó ${currency(alreadyPaid)}: el total no puede quedar por debajo.`
        : 'Lo que paga ahora no puede superar el total.';
    }
    return null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    setDone(null);
    const items = lines.map((line) => ({
      ...(line.product
        ? { productId: line.product.id, variantId: line.variantId }
        : { customName: line.name.trim() }),
      quantity: Number(line.quantity),
      unitPrice: Number(line.price),
      ...(line.resale ? { resalePrice: Number(line.resale) } : {}),
    }));
    if (order) {
      try {
        await salesService.updateWholesale(order.id, {
          items,
          notes: notes.trim() || undefined,
        });
        router.push(`/dashboard/sales/${order.id}`);
      } catch (reason) {
        setError(message(reason));
        setSaving(false);
      }
      return;
    }
    try {
      let buyerId = clientId;
      if (clientId === NEW_CLIENT) {
        const created = await clientsService.create({
          code: `MAY-${Date.now().toString(36)}`,
          businessName: newName.trim(),
          phone: newPhone.trim() || undefined,
          isCompany: false,
        });
        buyerId = created.id;
        // If the sale fails below, retrying must not create the client again.
        setClients((current) => [...current, created]);
        setClientId(created.id);
      }
      const sale = await salesService.createWholesale({
        branchId: warehouses.find((row) => row.id === warehouseId)!.branch_id,
        warehouseId,
        clientId: buyerId,
        notes: notes.trim() || undefined,
        items,
      });
      let warning: string | undefined;
      let paid = 0;
      if (depositAmount > 0) {
        try {
          await paymentsService.create(sale.id, {
            items: [{ method: depositMethod, amount: depositAmount }],
          });
          paid = depositAmount;
        } catch (reason) {
          warning = `La venta quedó guardada, pero no se registró el pago de ${currency(depositAmount)} (${message(reason)}). Cobralo desde Venta mayorista.`;
        }
      }
      setDone({
        id: sale.id,
        label: `VTA-${String(sale.sale_number).padStart(8, '0')}`,
        owed: Number((Number(sale.total) - paid).toFixed(2)),
        warning,
      });
      setLines([]);
      setClientId('');
      setNewName('');
      setNewPhone('');
      setNotes('');
      setDeposit('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (reason) {
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Preparando venta mayorista" />;
  if (loadError) {
    return (
      <ErrorState
        title="No se pudo abrir el pedido"
        description={loadError}
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-5 sm:p-8">
      <div>
        <Link
          href="/dashboard/wholesale"
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Venta mayorista
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {order
            ? `Modificar pedido VTA-${String(order.sale_number).padStart(8, '0')}`
            : 'Nueva venta mayorista'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {order
            ? 'Agregá, quitá o cambiá productos. El stock se ajusta solo por la diferencia.'
            : 'Los productos cargados se descuentan del stock. Los que no están cargados solo quedan detallados en la venta.'}
        </p>
      </div>
      {done ? (
        <div className="space-y-1 rounded-xl border border-success/30 bg-success-bg p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-4 text-success" aria-hidden />
              Venta {done.label} guardada.{' '}
              {done.owed > 0
                ? `Quedan ${currency(done.owed)} por cobrar.`
                : 'Quedó saldada.'}
            </span>
            <Link
              href={`/dashboard/sales/${done.id}`}
              className="font-medium text-primary hover:underline"
            >
              Ver / imprimir
            </Link>
          </div>
          {done.warning ? (
            <p className="text-destructive">{done.warning}</p>
          ) : null}
        </div>
      ) : null}
      <form className="space-y-5" onSubmit={save} noValidate>
        {order ? (
          <p className="text-sm">
            <span className="text-muted-foreground">Cliente: </span>
            <span className="font-medium">
              {order.client?.business_name ||
                [order.client?.first_name, order.client?.last_name]
                  .filter(Boolean)
                  .join(' ')}
            </span>
          </p>
        ) : (
        <Card>
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
            <Field label="Cliente">
              <select
                className={selectClass}
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              >
                <option value="">Elegir cliente</option>
                {can('clients.create') ? (
                  <option value={NEW_CLIENT}>+ Cliente nuevo</option>
                ) : null}
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {clientName(client)}
                    {Number(client.current_balance) > 0
                      ? ` (debe ${currency(client.current_balance)})`
                      : ''}
                  </option>
                ))}
              </select>
            </Field>
            {warehouses.length > 1 || !warehouseId ? (
              <Field label="Depósito">
                <select
                  className={selectClass}
                  value={warehouseId}
                  onChange={(event) => setWarehouseId(event.target.value)}
                >
                  <option value="">Elegir depósito</option>
                  {warehouses.map((row) => (
                    <option key={row.id} value={row.id}>
                      {branches.length > 1
                        ? `${branches.find((branch) => branch.id === row.branch_id)?.name} · ${row.name}`
                        : row.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {clientId === NEW_CLIENT ? (
              <div className="grid gap-4 rounded-xl border p-3 sm:col-span-2 sm:grid-cols-2">
                <p className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
                  <UserPlus className="size-4" aria-hidden />
                  Cliente nuevo
                </p>
                <Field label="Nombre o negocio">
                  <Input
                    maxLength={200}
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                  />
                </Field>
                <Field label="Teléfono (opcional)">
                  <Input
                    type="tel"
                    maxLength={50}
                    value={newPhone}
                    onChange={(event) => setNewPhone(event.target.value)}
                  />
                </Field>
              </div>
            ) : null}
          </CardContent>
        </Card>
        )}
        <Card>
          <CardContent className="space-y-4 pt-5">
            <div className="flex flex-wrap gap-2">
              <Input
                ref={searchRef}
                className="h-11 min-w-56 flex-1 text-base"
                aria-label="Buscar producto"
                placeholder="Escaneá el código o escribí nombre / SKU y Enter"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setScanError(null);
                }}
                onKeyDown={(event) => {
                  setScanError(null);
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
              <Button
                type="button"
                variant="outline"
                className="h-11"
                onClick={() => addUnlisted()}
              >
                <PackagePlus className="size-4" aria-hidden />
                Producto sin cargar
              </Button>
            </div>
            {scanError ? (
              <p className="text-sm text-destructive">{scanError}</p>
            ) : null}
            <BarcodeCameraDialog
              open={cameraOpen}
              onOpenChange={setCameraOpen}
              onDetected={(value) => {
                setScanError(null);
                resolveBarcode(value).catch(notFound);
              }}
            />
            {term ? (
              <div className="max-h-60 overflow-y-auto rounded-lg border">
                {results.term !== term ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">
                    Buscando
                  </p>
                ) : (
                  results.rows.map((product) => (
                    <button
                      type="button"
                      key={product.id}
                      className="flex w-full items-center border-b px-3 py-2 text-left text-sm hover:bg-muted"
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
                  ))
                )}
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium hover:bg-muted"
                  onClick={() => addUnlisted(term)}
                >
                  <PackagePlus className="size-4" aria-hidden />
                  Agregar «{term}» sin cargar
                </button>
              </div>
            ) : null}
            {lines.length === 0 && !term ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Todavía no agregaste productos.
              </p>
            ) : null}
            {lines.length > 0 ? (
              <div
                aria-hidden
                className={`hidden gap-3 border-b px-3 pb-2 text-xs font-medium text-muted-foreground md:grid ${columns}`}
              >
                <span>Producto</span>
                <span>Cantidad</span>
                <span>Precio mayorista</span>
                <span>Venta al público</span>
                <span className="text-right">Total</span>
              </div>
            ) : null}
            <div className="space-y-2 md:space-y-0 md:divide-y">
              {lines.map((line) => {
                const { product } = line;
                const update = (patch: Partial<Line>) =>
                  setLines((current) =>
                    current.map((row) =>
                      row.key === line.key ? { ...row, ...patch } : row,
                    ),
                  );
                // What this order already took is still available to it.
                const available =
                  Number(product?.total_stock ?? 0) + (line.taken ?? 0);
                const short =
                  product?.tracks_stock && Number(line.quantity) > available;
                return (
                  <div
                    key={line.key}
                    className={`grid grid-cols-2 items-end gap-3 rounded-xl border p-3 md:items-center md:rounded-none md:border-0 ${columns}`}
                  >
                    <div className="col-span-2 min-w-0 md:col-span-1">
                      {product ? (
                        <>
                          <p className="truncate font-medium">{product.name}</p>
                          <p
                            className={`text-xs ${short ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
                          >
                            {product.tracks_stock
                              ? `${short ? 'No alcanza: stock' : 'Stock'} ${formatQuantity(String(available), product.unit)}`
                              : 'No lleva stock'}
                            {Number(product.tax_rate) > 0
                              ? ` · + IVA ${Number(product.tax_rate)}%`
                              : ''}
                          </p>
                          {product.product_variant.length > 0 ? (
                            <select
                              aria-label={`Variante de ${product.name}`}
                              className={`mt-1 max-w-xs ${selectClass}`}
                              value={line.variantId ?? ''}
                              onChange={(event) =>
                                update({
                                  variantId: event.target.value || undefined,
                                })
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
                        </>
                      ) : (
                        <>
                          <Badge variant="warning" className="mb-1.5">
                            Sin cargar
                          </Badge>
                          <Input
                            aria-label="Nombre del producto sin cargar"
                            placeholder="Qué producto es"
                            maxLength={200}
                            value={line.name}
                            onChange={(event) =>
                              update({ name: event.target.value })
                            }
                          />
                        </>
                      )}
                    </div>
                    <Field label="Cantidad" compact>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.001"
                        step="0.001"
                        value={line.quantity}
                        onChange={(event) =>
                          update({ quantity: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Precio mayorista" compact>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        value={line.price}
                        onChange={(event) =>
                          update({ price: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Venta al público" compact>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        placeholder="Opcional"
                        value={line.resale}
                        onChange={(event) =>
                          update({ resale: event.target.value })
                        }
                      />
                    </Field>
                    <p className="pb-1.5 text-right text-sm font-semibold tabular-nums md:pb-0">
                      {currency(
                        (Number(line.quantity) || 0) * (Number(line.price) || 0),
                      )}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="max-md:col-span-2 max-md:justify-self-end"
                      aria-label={`Quitar ${line.name || 'producto sin cargar'}`}
                      onClick={() =>
                        setLines((current) =>
                          current.filter((row) => row.key !== line.key),
                        )
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
            {canCollect && !order ? (
              <Field label="Paga ahora (opcional)">
                <div className="flex gap-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={deposit}
                    onChange={(event) => setDeposit(event.target.value)}
                  />
                  <select
                    aria-label="Medio de pago"
                    className={selectClass}
                    value={depositMethod}
                    onChange={(event) => setDepositMethod(event.target.value)}
                  >
                    {DEPOSIT_METHODS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </Field>
            ) : null}
            <Field label="Observaciones">
              <Input
                maxLength={2000}
                placeholder="Ej.: paga el viernes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
          </CardContent>
        </Card>
        {/* Sticky, not fixed: the form's entrance animation traps fixed children. */}
        <div className="sticky bottom-2 z-20 space-y-2 rounded-2xl border border-border bg-background/95 px-4 py-3 shadow-md backdrop-blur sm:px-5">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-2xl font-semibold tabular-nums">
                {currency(totals.total)}
              </span>
              <span className="text-xs text-muted-foreground">
                {totals.tax > 0 ? `IVA ${currency(totals.tax)} · ` : ''}
                Queda debiendo {currency(Math.max(0, owed))}
              </span>
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={saving || lines.length === 0}
            >
              {saving
                ? 'Guardando'
                : order
                  ? 'Guardar cambios'
                  : 'Guardar venta'}
            </Button>
          </div>
        </div>
      </form>
    </main>
  );
}

function Field({
  label,
  compact = false,
  children,
}: {
  label: string;
  /** Inside the product table the column header replaces the label. */
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span className={compact ? 'md:sr-only' : undefined}>{label}</span>
      {children}
    </label>
  );
}

function clientName(client: Client) {
  return (
    client.business_name ||
    [client.first_name, client.last_name].filter(Boolean).join(' ') ||
    client.code
  );
}

function currency(value: string | number) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
  }).format(Number(value));
}

function message(reason: unknown) {
  return reason instanceof Error
    ? reason.message
    : 'No se pudo guardar la venta.';
}
