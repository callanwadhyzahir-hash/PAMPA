'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Wrench } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { orderNumber } from '@/lib/apple';
import { formatQuantity } from '@/lib/format';
import { ApiError } from '@/services/api';
import { purchaseOrdersService, type PurchaseOrderInput } from '@/services/inventory/purchase-orders.service';
import { suppliersService, type Supplier } from '@/services/inventory/suppliers.service';
import { warehousesService, type Warehouse } from '@/services/inventory/warehouses.service';

type Row = {
  key: string;
  kind: 'stock' | 'repair';
  productId: string | null;
  description: string;
  detail: string;
  quantity: string;
  supplierId: string;
  selected: boolean;
  partRequestId?: string;
  repair?: { id: string; order_number: string; urgent: boolean };
};

const NO_SUPPLIER = '';
const selectClass = 'h-9 rounded-sm border border-border bg-card px-2 text-sm text-foreground';

export default function ReorderPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyGroup, setBusyGroup] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([purchaseOrdersService.suggestions(), suppliersService.list(), warehousesService.list()])
      .then(([suggestions, supplierRows, warehouseRows]) => {
        if (!active) return;
        const usable = warehouseRows.filter((warehouse) => warehouse.is_active);
        setSuppliers(supplierRows);
        setWarehouses(usable);
        setWarehouseId(usable[0]?.id ?? '');
        setRows([
          ...suggestions.part_requests.map<Row>((request) => ({
            key: `r:${request.id}`,
            kind: 'repair',
            productId: request.product?.id ?? null,
            description: request.product?.name ?? request.description,
            detail: `Orden ${orderNumber(request.repair_order.order_number)} · ${[request.repair_order.device_brand, request.repair_order.device_model].filter(Boolean).join(' ')}`,
            quantity: String(Number(request.quantity)),
            supplierId: request.supplier?.id ?? NO_SUPPLIER,
            selected: true,
            partRequestId: request.id,
            repair: {
              id: request.repair_order.id,
              order_number: request.repair_order.order_number,
              urgent: request.repair_order.priority === 'URGENT',
            },
          })),
          ...suggestions.low_stock.map<Row>((row) => ({
            key: `p:${row.product.id}`,
            kind: 'stock',
            productId: row.product.id,
            description: row.product.name,
            detail: `Hay ${formatQuantity(row.quantity, row.product.unit)} · mínimo ${formatQuantity(row.minimum, row.product.unit)}${Number(row.on_order) > 0 ? ` · ya pedidos ${formatQuantity(row.on_order, row.product.unit)}` : ''}`,
            quantity: String(Number(row.suggested)),
            supplierId: row.supplier?.id ?? NO_SUPPLIER,
            selected: true,
          })),
        ]);
      })
      .catch((reason: unknown) => active && setError(messageOf(reason, 'No se pudo armar la lista.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const groups = useMemo(() => {
    const bySupplier = new Map<string, Row[]>();
    for (const row of rows) bySupplier.set(row.supplierId, [...(bySupplier.get(row.supplierId) ?? []), row]);
    const named = [...bySupplier.entries()]
      .filter(([supplierId]) => supplierId !== NO_SUPPLIER)
      .map(([supplierId, items]) => ({
        supplierId,
        name: suppliers.find((supplier) => supplier.id === supplierId)?.name ?? 'Proveedor',
        items,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const unassigned = bySupplier.get(NO_SUPPLIER);
    return unassigned ? [...named, { supplierId: NO_SUPPLIER, name: 'Sin proveedor', items: unassigned }] : named;
  }, [rows, suppliers]);

  function update(key: string, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  async function createOrder(supplierId: string, items: Row[]) {
    setError(null);
    const chosen = items.filter((row) => row.selected && Number(row.quantity) > 0);
    if (!warehouseId) return setError('Elegí el depósito donde va a entrar lo pedido.');
    if (chosen.length === 0) return setError('Tildá al menos un renglón con cantidad.');

    // Same catalog product twice (low stock + a repair) becomes one line.
    const lines = new Map<string, PurchaseOrderInput['items'][number]>();
    for (const row of chosen) {
      const key = row.productId ?? row.key;
      const current = lines.get(key);
      const ids = row.partRequestId ? [row.partRequestId] : [];
      if (current) {
        current.quantity += Number(row.quantity);
        current.partRequestIds = [...(current.partRequestIds ?? []), ...ids];
      } else {
        lines.set(key, {
          productId: row.productId,
          description: row.productId ? null : row.description,
          quantity: Number(row.quantity),
          partRequestIds: ids,
        });
      }
    }

    setBusyGroup(supplierId);
    try {
      const order = await purchaseOrdersService.create({ supplierId, warehouseId, items: [...lines.values()] });
      router.push(`/dashboard/stock/orders/${order.id}?created=1`);
    } catch (reason) {
      setError(messageOf(reason, 'No se pudo armar el pedido.'));
      setBusyGroup(null);
    }
  }

  if (loading) return <LoadingState label="Armando la lista para pedir" />;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Para pedir</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Repuestos que esperan las reparaciones y productos por debajo del mínimo, agrupados por el último proveedor que los trajo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {warehouses.length > 1 ? (
            <label className="flex items-center gap-2 text-sm">
              Entra en
              <select className={selectClass} value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <Link href="/dashboard/stock/orders" className={buttonVariants({ variant: 'outline' })}>
            <ClipboardList className="size-4" /> Pedidos
          </Link>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      {rows.length === 0 ? (
        <ErrorState
          title="No falta nada por ahora"
          description="Acá aparecen los repuestos que anotan los técnicos y los productos que bajan del stock mínimo (se configura en Stock)."
        />
      ) : (
        groups.map((group) => {
          const selectedCount = group.items.filter((row) => row.selected).length;
          return (
            <Card key={group.supplierId || 'none'}>
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>{group.name}</CardTitle>
                    <CardDescription>
                      {group.supplierId
                        ? `${group.items.length} ${group.items.length === 1 ? 'renglón' : 'renglones'}`
                        : 'Elegí a quién pedírselo en cada renglón.'}
                    </CardDescription>
                  </div>
                  {group.supplierId ? (
                    <Button
                      disabled={busyGroup !== null || selectedCount === 0}
                      onClick={() => void createOrder(group.supplierId, group.items)}
                    >
                      {busyGroup === group.supplierId ? 'Armando…' : `Armar pedido (${selectedCount})`}
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="pt-2">
                <ul className="divide-y divide-border">
                  {group.items.map((row) => (
                    <li key={row.key} className="grid gap-2 py-3 sm:grid-cols-[auto_minmax(0,1fr)_6rem_12rem] sm:items-center">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={row.selected}
                        aria-label={`Incluir ${row.description}`}
                        onChange={(event) => update(row.key, { selected: event.target.checked })}
                      />
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          {row.description}
                          {row.kind === 'repair' ? (
                            <Badge variant={row.repair?.urgent ? 'danger' : 'info'}>
                              <Wrench className="size-3" /> Reparación{row.repair?.urgent ? ' urgente' : ''}
                            </Badge>
                          ) : (
                            <Badge variant="warning">Stock bajo</Badge>
                          )}
                          {row.kind === 'repair' && !row.productId ? <Badge>Fuera del catálogo</Badge> : null}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {row.repair ? (
                            <Link className="hover:underline" href={`/dashboard/repairs/${row.repair.id}`}>
                              {row.detail}
                            </Link>
                          ) : (
                            row.detail
                          )}
                        </p>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        aria-label="Cantidad a pedir"
                        value={row.quantity}
                        onChange={(event) => update(row.key, { quantity: event.target.value })}
                      />
                      <select
                        className={selectClass}
                        aria-label="Proveedor"
                        value={row.supplierId}
                        onChange={(event) => update(row.key, { supplierId: event.target.value })}
                      >
                        <option value={NO_SUPPLIER}>Sin proveedor</option>
                        {suppliers.map((supplier) => (
                          <option key={supplier.id} value={supplier.id}>
                            {supplier.name}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })
      )}
      {suppliers.length === 0 && rows.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Todavía no tenés proveedores. <Link className="text-primary hover:underline" href="/dashboard/suppliers">Cargalos acá</Link> para poder armar pedidos.
        </p>
      ) : null}
    </main>
  );
}

function messageOf(reason: unknown, fallback: string) {
  if (reason instanceof ApiError || reason instanceof Error) return reason.message;
  return fallback;
}
