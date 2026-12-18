'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeftRight, Boxes, Camera, ScanLine, SlidersHorizontal, X } from 'lucide-react';

import { BarcodeCameraDialog } from '@/components/barcode';
import { ErrorState, LoadingState, ProductImage } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuthSession } from '@/hooks/use-auth-session';
import { useBarcodeEntry } from '@/hooks/use-barcode-entry';
import { ApiError } from '@/services/api';
import {
  productsService,
  type Product,
} from '@/services/catalog/products.service';
import {
  stockService,
  type StockRow,
  type StockSummary,
} from '@/services/inventory/stock.service';
import {
  warehousesService,
  type Warehouse,
} from '@/services/inventory/warehouses.service';
import { formatQuantity } from '@/lib/format';

type Action = 'adjust' | 'transfer' | null;

export default function StockPage() {
  const { user } = useAuthSession();
  const [rows, setRows] = useState<StockRow[]>([]);
  const [summary, setSummary] = useState<StockSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [movementType, setMovementType] =
    useState<'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT'>('ADJUSTMENT_IN');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');

  const canAdjust = user?.permissions.includes('stock.adjust') ?? false;
  // "Ingresar mercadería": can add stock but never lower it.
  const canReceive = canAdjust || (user?.permissions.includes('stock.receive') ?? false);
  const canTransfer = user?.permissions.includes('stock.transfer') ?? false;
  const selectedProduct = products.find((product) => product.id === productId);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [stockRows, stockSummary, productPage, warehouseRows] =
        await Promise.all([
          stockService.list(),
          stockService.summary(),
          productsService.list({ isActive: true, limit: 100 }),
          warehousesService.list(),
        ]);
      setRows(stockRows);
      setSummary(stockSummary);
      setProducts(
        productPage.items.filter(
          (product) => product.tracks_stock && product.is_active,
        ),
      );
      setWarehouses(
        warehouseRows.filter((warehouse) => warehouse.is_active),
      );
    } catch (reasonValue) {
      setError(errorMessage(reasonValue));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function resetAction(next: Action) {
    setAction(next);
    setProductId('');
    setWarehouseId('');
    setTargetWarehouseId('');
    setMovementType('ADJUSTMENT_IN');
    setQuantity('');
    setReason('');
    setError(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (action === 'adjust') {
        await stockService.adjust({
          productId,
          warehouseId,
          movementType,
          quantity: Number(quantity),
          reason,
        });
      } else {
        await stockService.transfer({
          productId,
          sourceWarehouseId: warehouseId,
          targetWarehouseId,
          quantity: Number(quantity),
          reason,
        });
      }
      setAction(null);
      await load();
    } catch (reasonValue) {
      setError(errorMessage(reasonValue));
    } finally {
      setSaving(false);
    }
  }

  if (loading && !summary) return <LoadingState label="Cargando stock" />;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Stock</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Saldos actuales por producto y depósito.
          </p>
        </div>
        <div className="flex gap-2">
          {canReceive ? (
            <Button variant="outline" onClick={() => setScanOpen(true)}>
              <ScanLine className="size-4" aria-hidden />
              Cargar con escáner
            </Button>
          ) : null}
          {canReceive ? (
            <Button variant="outline" onClick={() => resetAction('adjust')}>
              <SlidersHorizontal className="size-4" aria-hidden />
              {canAdjust ? 'Ajustar' : 'Ingresar mercadería'}
            </Button>
          ) : null}
          {canTransfer ? (
            <Button onClick={() => resetAction('transfer')}>
              <ArrowLeftRight className="size-4" aria-hidden />
              Transferir
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Metric label="Productos" value={summary?.products ?? 0} />
        <Metric label="Unidades" value={summary?.units ?? '0'} />
        <Metric label="Depósitos" value={summary?.warehouses ?? 0} />
        <Metric label="Stock bajo" value={summary?.lowStock ?? 0} warning />
        <Metric label="Sin stock" value={summary?.outOfStock ?? 0} warning />
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Posiciones de stock</CardTitle>
          <CardDescription>
            Cada saldo se actualiza únicamente mediante un movimiento.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <ErrorState
              title="Todavía no hay stock"
              description="Registrá un ingreso inicial o ajuste para comenzar."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead>Sucursal</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const low = Number(row.quantity) <= Number(row.minimum_quantity);
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <ProductImage
                            src={row.product.image_url}
                            alt={row.product.name}
                            size="sm"
                          />
                          <div>
                            <p className="font-medium">{row.product.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {row.product.code}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{row.warehouse.name}</TableCell>
                      <TableCell>{row.warehouse.branch.name}</TableCell>
                      <TableCell>
                        {formatQuantity(row.quantity, row.product.unit)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            Number(row.quantity) <= 0
                              ? 'danger'
                              : low
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {Number(row.quantity) <= 0
                            ? 'Sin stock'
                            : low
                              ? 'Stock bajo'
                              : 'Disponible'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(action)} onOpenChange={() => setAction(null)}>
        <DialogContent>
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>
                {action === 'adjust' ? (canAdjust ? 'Ajustar stock' : 'Ingresar mercadería') : 'Transferir stock'}
              </DialogTitle>
              <DialogDescription>
                La operación genera movimientos inmutables y auditables.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <SelectField
                label="Producto"
                value={productId}
                onChange={setProductId}
                options={products.map((product) => ({
                  value: product.id,
                  label: `${product.name} · ${product.code}`,
                }))}
              />
              {selectedProduct ? (
                <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2">
                  <ProductImage
                    src={selectedProduct.image_url}
                    alt={selectedProduct.name}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-medium">{selectedProduct.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {selectedProduct.code} · Stock actual{' '}
                      {formatQuantity(selectedProduct.total_stock, selectedProduct.unit)}
                    </p>
                  </div>
                </div>
              ) : null}
              <SelectField
                label={action === 'transfer' ? 'Depósito de origen' : 'Depósito'}
                value={warehouseId}
                onChange={setWarehouseId}
                options={warehouses.map((warehouse) => ({
                  value: warehouse.id,
                  label: `${warehouse.name} · ${warehouse.branch.name}`,
                }))}
              />
              {action === 'transfer' ? (
                <SelectField
                  label="Depósito de destino"
                  value={targetWarehouseId}
                  onChange={setTargetWarehouseId}
                  options={warehouses
                    .filter((warehouse) => warehouse.id !== warehouseId)
                    .map((warehouse) => ({
                      value: warehouse.id,
                      label: `${warehouse.name} · ${warehouse.branch.name}`,
                    }))}
                />
              ) : (
                <label className="space-y-1.5 text-sm font-medium">
                  <span>Tipo</span>
                  <select
                    className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm"
                    value={movementType}
                    onChange={(event) =>
                      setMovementType(
                        event.target.value as typeof movementType,
                      )
                    }
                  >
                    <option value="ADJUSTMENT_IN">Ingreso</option>
                    {canAdjust ? <option value="ADJUSTMENT_OUT">Egreso</option> : null}
                  </select>
                </label>
              )}
              <label className="space-y-1.5 text-sm font-medium">
                <span>Cantidad</span>
                <Input
                  required
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>Motivo</span>
                <Input
                  required
                  minLength={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAction(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Procesando' : 'Confirmar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <QuickScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        warehouses={warehouses}
        entryOnly={!canAdjust}
        onAdjusted={load}
      />
    </main>
  );
}

interface ScannedLine {
  product: Product;
  quantity: string;
}

function QuickScanDialog({
  open,
  onOpenChange,
  warehouses,
  entryOnly,
  onAdjusted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: Warehouse[];
  /** Users with only stock.receive: entries allowed, no "Egreso". */
  entryOnly: boolean;
  onAdjusted: () => Promise<void>;
}) {
  const [barcode, setBarcode] = useState('');
  const [lines, setLines] = useState<ScannedLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState('');
  const [movementType, setMovementType] =
    useState<'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT'>('ADJUSTMENT_IN');
  const [reason, setReason] = useState('Carga por escaneo');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Lines live in a ref too so fast consecutive scans never read stale state.
  const linesRef = useRef<ScannedLine[]>([]);

  function updateLines(next: ScannedLine[]) {
    linesRef.current = next;
    setLines(next);
  }

  function resetAll() {
    updateLines([]);
    setBarcode('');
    setError(null);
    setNotice(null);
    setMovementType('ADJUSTMENT_IN');
    setReason('Carga por escaneo');
  }

  function addOne(product: Product) {
    const current = linesRef.current;
    const index = current.findIndex((line) => line.product.id === product.id);
    if (index >= 0) {
      const next = [...current];
      const quantity = (Number(next[index].quantity) || 0) + 1;
      next[index] = { ...next[index], quantity: String(quantity) };
      // Move the last scanned product to the top so it is always visible.
      next.unshift(...next.splice(index, 1));
      updateLines(next);
    } else {
      updateLines([{ product, quantity: '1' }, ...current]);
    }
  }

  async function resolveBarcode(value: string) {
    const code = value.trim();
    if (!code) return;
    setError(null);
    setNotice(null);
    const known = linesRef.current.find(
      (line) =>
        line.product.barcode === code ||
        (line.product.extra_barcodes ?? []).includes(code),
    );
    if (known) {
      addOne(known.product);
      return;
    }
    try {
      // Exact tenant-scoped backend lookup, same contract as Ventas.
      const found = await productsService.findByBarcode(code);
      if (!found.tracks_stock) {
        setError(`${found.name} no controla stock.`);
        return;
      }
      addOne(found);
    } catch {
      setError(`No se encontró un producto con el código ${code}.`);
    }
  }

  const barcodeEntry = useBarcodeEntry({
    value: barcode,
    onScan: async (value) => {
      setBarcode('');
      await resolveBarcode(value);
    },
    inputRef,
    disabled: saving,
  });

  function setLineQuantity(productId: string, quantity: string) {
    updateLines(
      linesRef.current.map((line) =>
        line.product.id === productId ? { ...line, quantity } : line,
      ),
    );
  }

  function removeLine(productId: string) {
    updateLines(
      linesRef.current.filter((line) => line.product.id !== productId),
    );
  }

  const totalUnits = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0),
    0,
  );
  const invalid = lines.some((line) => !(Number(line.quantity) > 0));

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (lines.length === 0 || invalid) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const pending = [...linesRef.current];
    let applied = 0;
    try {
      for (const line of pending) {
        await stockService.adjust({
          productId: line.product.id,
          warehouseId,
          movementType,
          quantity: Number(line.quantity),
          reason,
        });
        applied += 1;
        // Drop each applied line right away so a failure never double-loads it.
        updateLines(
          linesRef.current.filter(
            (current) => current.product.id !== line.product.id,
          ),
        );
      }
      setNotice(
        `Listo: ${applied} ${applied === 1 ? 'producto actualizado' : 'productos actualizados'}.`,
      );
    } catch (reasonValue) {
      setError(
        `${errorMessage(reasonValue)}${applied > 0 ? ` Se aplicaron ${applied}; los que quedan en la lista no se cargaron.` : ''}`,
      );
    } finally {
      if (applied > 0) await onAdjusted();
      setSaving(false);
      inputRef.current?.focus();
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && linesRef.current.length > 0 && !saving) {
          const discard = window.confirm(
            'Hay productos escaneados sin confirmar. ¿Cerrar y descartarlos?',
          );
          if (!discard) return;
        }
        onOpenChange(next);
        if (!next) resetAll();
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cargar stock escaneando</DialogTitle>
          <DialogDescription>
            Elegí el depósito y escaneá con la pistola o la cámara. Cada código
            distinto agrega un producto; si repetís el mismo, suma uno. Podés
            corregir las cantidades antes de confirmar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={confirm} className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Depósito"
              value={warehouseId}
              onChange={setWarehouseId}
              options={warehouses.map((warehouse) => ({
                value: warehouse.id,
                label: `${warehouse.name} · ${warehouse.branch.name}`,
              }))}
            />
            <label className="space-y-1.5 text-sm font-medium">
              <span>Tipo</span>
              <select
                className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm"
                value={movementType}
                onChange={(event) =>
                  setMovementType(event.target.value as typeof movementType)
                }
              >
                <option value="ADJUSTMENT_IN">Ingreso (suma stock)</option>
                {entryOnly ? null : (
                  <option value="ADJUSTMENT_OUT">Egreso (resta stock)</option>
                )}
              </select>
            </label>
          </div>
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              autoFocus
              placeholder="Escanear código de barras"
              value={barcode}
              onChange={(event) => setBarcode(event.target.value)}
              onKeyDown={barcodeEntry.onKeyDown}
              disabled={saving}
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
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {notice ? <p className="text-sm text-emerald-700">{notice}</p> : null}
          {lines.length > 0 ? (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {lines.map((line) => (
                <div
                  key={line.product.id}
                  className="flex items-center gap-3 rounded-xl border p-2"
                >
                  <ProductImage
                    src={line.product.image_url}
                    alt={line.product.name}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {line.product.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {line.product.barcode ?? line.product.code} · Stock actual{' '}
                      {formatQuantity(line.product.total_stock, line.product.unit)}
                    </p>
                  </div>
                  <Input
                    aria-label={`Cantidad de ${line.product.name}`}
                    className="w-20 text-right"
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={line.quantity}
                    onChange={(event) =>
                      setLineQuantity(line.product.id, event.target.value)
                    }
                    onKeyDown={(event) => {
                      // Enter in a quantity box returns to the scanner instead of submitting.
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        inputRef.current?.focus();
                      }
                    }}
                    disabled={saving}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${line.product.name}`}
                    onClick={() => removeLine(line.product.id)}
                    disabled={saving}
                  >
                    <X className="size-4" aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
              Todavía no escaneaste productos.
            </p>
          )}
          {lines.length > 0 ? (
            <>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Motivo</span>
                <Input
                  required
                  minLength={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {lines.length} {lines.length === 1 ? 'producto' : 'productos'}{' '}
                  · {totalUnits} {totalUnits === 1 ? 'unidad' : 'unidades'}
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => updateLines([])}
                    disabled={saving}
                  >
                    Vaciar
                  </Button>
                  <Button
                    type="submit"
                    disabled={saving || invalid || !warehouseId}
                  >
                    {saving ? 'Guardando' : 'Confirmar carga'}
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (
                linesRef.current.length > 0 &&
                !window.confirm(
                  'Hay productos escaneados sin confirmar. ¿Cerrar y descartarlos?',
                )
              ) {
                return;
              }
              onOpenChange(false);
              resetAll();
            }}
          >
            Cerrar
          </Button>
        </DialogFooter>
        <BarcodeCameraDialog
          open={cameraOpen}
          onOpenChange={setCameraOpen}
          onDetected={(value) => void resolveBarcode(value)}
        />
      </DialogContent>
    </Dialog>
  );
}

function Metric({
  label,
  value,
  warning,
}: {
  label: string;
  value: string | number;
  warning?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <Boxes
          className={warning ? 'size-5 text-amber-600' : 'size-5 text-primary'}
          aria-hidden
        />
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      <select
        required
        className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Seleccionar</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function errorMessage(reason: unknown) {
  return reason instanceof ApiError
    ? reason.message
    : reason instanceof Error
      ? reason.message
      : 'No se pudo completar la operación.';
}
