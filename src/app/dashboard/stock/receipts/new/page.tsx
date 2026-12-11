'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, PackagePlus, ScanBarcode, Trash2 } from 'lucide-react';

import { LoadingState, ProductPickerRow } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { formatMoney } from '@/lib/format';
import { canSeeCosts, hasPermission } from '@/lib/permissions';
import { ApiError } from '@/services/api';
import { productsService, type Product } from '@/services/catalog/products.service';
import { stockReceiptsService } from '@/services/inventory/stock-receipts.service';
import { suppliersService, type Supplier } from '@/services/inventory/suppliers.service';
import { warehousesService, type Warehouse } from '@/services/inventory/warehouses.service';

type Line = {
  key: string;
  product: Product;
  variantId: string;
  quantity: string;
  unitCost: string;
};

const NEW_SUPPLIER = '__new__';
const selectClass =
  'h-10 w-full rounded-sm border border-border bg-card px-3 text-sm text-foreground disabled:opacity-60';

export default function NewStockReceiptPage() {
  const router = useRouter();
  const { user, loading: sessionLoading } = useAuthSession();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [warehouseId, setWarehouseId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const visibleResults = query.trim().length >= 2 ? results : [];
  const ownerView = canSeeCosts(user);
  const allowed = hasPermission(user, 'stock.receive') || hasPermission(user, 'stock.adjust');

  useEffect(() => {
    let active = true;
    Promise.all([warehousesService.list(), suppliersService.list()])
      .then(([warehouseRows, supplierRows]) => {
        if (!active) return;
        const usable = warehouseRows.filter((warehouse) => warehouse.is_active);
        setWarehouses(usable);
        setSuppliers(supplierRows);
        setWarehouseId((current) => current || usable[0]?.id || '');
      })
      .catch((reason: unknown) => active && setError(errorMessage(reason, 'No se pudieron cargar los depósitos.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  // Typed search (debounced). A scanner types fast and ends with Enter, handled in onKeyDown.
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      productsService
        .list({ search: term, isActive: true, limit: 8 })
        .then((page) => active && setResults(page.items.filter((product) => product.tracks_stock)))
        .catch(() => active && setResults([]))
        .finally(() => active && setSearching(false));
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  function addProduct(product: Product) {
    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id && line.variantId === '');
      if (existing) {
        return current.map((line) =>
          line === existing ? { ...line, quantity: String(Number(line.quantity || 0) + 1) } : line,
        );
      }
      return [
        ...current,
        { key: `${product.id}-${Date.now()}`, product, variantId: '', quantity: '1', unitCost: '' },
      ];
    });
    setNotice(`Agregado: ${product.name}`);
    setQuery('');
    setResults([]);
    searchRef.current?.focus();
  }

  async function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    if (visibleResults.length === 1) {
      addProduct(visibleResults[0]);
      return;
    }
    try {
      const product = await productsService.findByBarcode(term);
      if (!product.tracks_stock) {
        setNotice(`"${product.name}" no lleva control de stock.`);
        return;
      }
      addProduct(product);
    } catch {
      setNotice(`No encontramos un producto con el código "${term}". Buscalo por nombre o cargalo en Productos.`);
    }
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  const total = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const cost = Number(line.unitCost);
        const quantity = Number(line.quantity);
        return line.unitCost !== '' && cost >= 0 && quantity > 0 ? sum + cost * quantity : sum;
      }, 0),
    [lines],
  );
  const units = lines.reduce((sum, line) => sum + (Number(line.quantity) > 0 ? Number(line.quantity) : 0), 0);

  async function submit() {
    setError(null);
    if (!warehouseId) return setError('Elegí el depósito donde entra la mercadería.');
    if (lines.length === 0) return setError('Agregá al menos un producto.');
    const invalid = lines.find((line) => !(Number(line.quantity) > 0));
    if (invalid) return setError(`Revisá la cantidad de "${invalid.product.name}".`);
    const badCost = lines.find((line) => line.unitCost !== '' && !(Number(line.unitCost) >= 0));
    if (badCost) return setError(`Revisá el costo de "${badCost.product.name}".`);

    setSaving(true);
    try {
      let resolvedSupplierId: string | null = supplierId && supplierId !== NEW_SUPPLIER ? supplierId : null;
      if (supplierId === NEW_SUPPLIER) {
        if (newSupplierName.trim().length < 2) {
          setSaving(false);
          return setError('Escribí el nombre del proveedor nuevo.');
        }
        const created = await suppliersService.create({
          name: newSupplierName.trim(),
          phone: newSupplierPhone.trim() || null,
        });
        resolvedSupplierId = created.id;
        setSuppliers((current) => [...current, created]);
        setSupplierId(created.id);
      }
      const receipt = await stockReceiptsService.create({
        warehouseId,
        supplierId: resolvedSupplierId,
        documentNumber: documentNumber.trim() || null,
        notes: notes.trim() || null,
        items: lines.map((line) => ({
          productId: line.product.id,
          ...(line.variantId ? { variantId: line.variantId } : {}),
          quantity: Number(line.quantity),
          unitCost: line.unitCost === '' ? null : Number(line.unitCost),
        })),
      });
      let photoFailed = false;
      if (photo) {
        await stockReceiptsService.uploadAttachment(receipt.id, photo).catch(() => {
          photoFailed = true;
        });
      }
      router.push(`/dashboard/stock/receipts/${receipt.id}?created=1${photoFailed ? '&photo=failed' : ''}`);
    } catch (reason) {
      setError(errorMessage(reason, 'No se pudo guardar el ingreso.'));
      setSaving(false);
    }
  }

  if (sessionLoading || loading) return <LoadingState label="Preparando el ingreso" />;
  if (!allowed) {
    return (
      <main className="mx-auto w-full max-w-3xl p-5 sm:p-8">
        <p className="text-sm text-muted-foreground">No tenés permiso para ingresar mercadería.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-5 pb-28 sm:p-8 sm:pb-28">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/dashboard/stock/receipts"
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Ingresos
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Ingresar mercadería</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Escaneá o buscá cada producto del remito. Si escaneás dos veces el mismo, suma uno.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Datos del remito</CardTitle>
          <CardDescription>Todo es opcional salvo el depósito.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Depósito</span>
            <select className={selectClass} value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
              {warehouses.length === 0 ? <option value="">No hay depósitos activos</option> : null}
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Proveedor</span>
            <select className={selectClass} value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">Sin proveedor</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
              <option value={NEW_SUPPLIER}>+ Proveedor nuevo…</option>
            </select>
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">N° de remito o factura</span>
            <Input
              value={documentNumber}
              maxLength={60}
              placeholder="Ej: 0001-00012345"
              onChange={(event) => setDocumentNumber(event.target.value)}
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Foto del remito</span>
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-sm border border-dashed border-border px-3 text-muted-foreground hover:text-foreground">
              <Camera className="size-4 shrink-0" />
              <span className="truncate">{photo ? photo.name : 'Sacar o elegir foto'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
              />
            </label>
          </label>
          {supplierId === NEW_SUPPLIER ? (
            <div className="grid gap-4 rounded-lg border border-dashed border-border p-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-4">
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">Nombre del proveedor</span>
                <Input
                  value={newSupplierName}
                  maxLength={150}
                  autoFocus
                  placeholder="Ej: Distribuidora Once"
                  onChange={(event) => setNewSupplierName(event.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">WhatsApp o teléfono (opcional)</span>
                <Input
                  value={newSupplierPhone}
                  maxLength={40}
                  inputMode="tel"
                  placeholder="Ej: +54 9 11 5555-5555"
                  onChange={(event) => setNewSupplierPhone(event.target.value)}
                />
              </label>
            </div>
          ) : null}
          <label className="space-y-1.5 text-sm sm:col-span-2 lg:col-span-4">
            <span className="font-medium">Notas</span>
            <Input
              value={notes}
              maxLength={1000}
              placeholder="Ej: faltó una caja, la mandan el lunes"
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Productos</CardTitle>
          <CardDescription>
            {ownerView
              ? 'El costo que cargues pasa a ser el costo del producto (último costo).'
              : 'Si tenés el costo en el remito, cargalo: lo ve sólo el dueño. Si no lo sabés, dejalo vacío.'}
          </CardDescription>
          <div className="relative pt-3">
            <ScanBarcode className="pointer-events-none absolute left-3 top-[1.4rem] size-4 text-muted-foreground" />
            <Input
              ref={searchRef}
              autoFocus
              value={query}
              placeholder="Escaneá el código de barras o escribí el nombre"
              className="pl-9"
              onChange={(event) => {
                setQuery(event.target.value);
                setNotice(null);
              }}
              onKeyDown={(event) => void onSearchKeyDown(event)}
            />
            {visibleResults.length > 0 ? (
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
                {visibleResults.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    className="block w-full px-3 py-2 text-left hover:bg-muted"
                    onClick={() => addProduct(product)}
                  >
                    <ProductPickerRow
                      imageUrl={product.image_url}
                      name={product.name}
                      code={product.code}
                      barcode={product.barcode}
                      meta={`Stock ${Number(product.total_stock)}`}
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {searching ? <p className="text-xs text-muted-foreground">Buscando…</p> : null}
          {notice ? <p className="text-xs text-muted-foreground">{notice}</p> : null}
        </CardHeader>
        <CardContent className="pt-4">
          {lines.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
              <PackagePlus className="size-8" />
              Todavía no agregaste productos.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {lines.map((line) => {
                const subtotal =
                  line.unitCost !== '' && Number(line.quantity) > 0 ? Number(line.unitCost) * Number(line.quantity) : null;
                return (
                  <li key={line.key} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_8rem_auto] sm:items-end">
                    <div className="min-w-0 space-y-1.5">
                      <ProductPickerRow
                        imageUrl={line.product.image_url}
                        name={line.product.name}
                        code={line.product.code}
                        barcode={line.product.barcode}
                      />
                      {line.product.product_variant.length > 0 ? (
                        <select
                          className={selectClass}
                          value={line.variantId}
                          aria-label="Variante"
                          onChange={(event) => updateLine(line.key, { variantId: event.target.value })}
                        >
                          <option value="">Sin variante</option>
                          {line.product.product_variant.map((variant) => (
                            <option key={variant.id} value={variant.id}>
                              {variant.label}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                    <label className="space-y-1 text-xs text-muted-foreground">
                      Cantidad
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        inputMode="decimal"
                        value={line.quantity}
                        onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                      />
                    </label>
                    <label className="space-y-1 text-xs text-muted-foreground">
                      Costo unitario
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder={ownerView && line.product.cost ? `Hoy ${formatMoney(line.product.cost)}` : 'Opcional'}
                        value={line.unitCost}
                        onChange={(event) => updateLine(line.key, { unitCost: event.target.value })}
                      />
                    </label>
                    <div className="text-sm sm:pb-2 sm:text-right">
                      <span className="text-xs text-muted-foreground sm:hidden">Subtotal: </span>
                      {subtotal === null ? '—' : formatMoney(subtotal)}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${line.product.name}`}
                      onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <p className="text-sm text-muted-foreground">
            {lines.length} {lines.length === 1 ? 'producto' : 'productos'} · {units} {units === 1 ? 'unidad' : 'unidades'}
            {total > 0 ? ` · ${formatMoney(total)}` : ''}
          </p>
          <Button type="button" disabled={saving || lines.length === 0} onClick={() => void submit()}>
            {saving ? 'Guardando…' : 'Confirmar ingreso'}
          </Button>
        </div>
      </div>
    </main>
  );
}

function errorMessage(reason: unknown, fallback: string) {
  if (reason instanceof ApiError || reason instanceof Error) return reason.message;
  return fallback;
}
