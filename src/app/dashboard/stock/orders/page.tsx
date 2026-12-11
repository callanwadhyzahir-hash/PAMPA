'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ShoppingBasket } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiError } from '@/services/api';
import {
  PURCHASE_ORDER_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_VARIANT as STATUS_VARIANT,
  purchaseOrdersService,
  type PurchaseOrderSummary,
} from '@/services/inventory/purchase-orders.service';

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<PurchaseOrderSummary[]>([]);
  const [status, setStatus] = useState('OPEN');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    purchaseOrdersService
      .list(status || undefined)
      .then((rows) => {
        if (!active) return;
        setOrders(rows);
        setError(null);
      })
      .catch((reason: unknown) =>
        active && setError(reason instanceof ApiError ? reason.message : 'No se pudieron cargar los pedidos.'),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [status]);

  if (loading) return <LoadingState label="Cargando pedidos" />;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pedidos a proveedores</h1>
          <p className="mt-1 text-sm text-muted-foreground">Lo que pediste y todavía no llegó, y el historial.</p>
        </div>
        <Link href="/dashboard/stock/reorder" className={buttonVariants()}>
          <ShoppingBasket className="size-4" /> Para pedir
        </Link>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{status === 'OPEN' ? 'Por llegar' : 'Todos los pedidos'}</CardTitle>
            <select
              className="h-9 rounded-sm border border-border bg-card px-2 text-sm text-foreground"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Estado"
            >
              <option value="OPEN">Por llegar</option>
              <option value="">Todos</option>
              <option value="RECEIVED">Recibidos</option>
              <option value="CANCELLED">Cancelados</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <ErrorState
              title={status === 'OPEN' ? 'No hay pedidos por llegar' : 'No hay pedidos'}
              description="Armá uno desde Para pedir."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead className="text-right">Llegaron</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow
                    key={order.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/dashboard/stock/orders/${order.id}`)}
                  >
                    <TableCell className="font-medium">
                      <Link href={`/dashboard/stock/orders/${order.id}`}>{order.code}</Link>
                    </TableCell>
                    <TableCell>{dateFormat.format(new Date(order.created_at))}</TableCell>
                    <TableCell>{order.supplier.name}</TableCell>
                    <TableCell className="text-right">
                      {order.fully_received_count} de {order.item_count}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={STATUS_VARIANT[order.status]}>{PURCHASE_ORDER_STATUS_LABELS[order.status]}</Badge>
                        {order.status === 'OPEN' && !order.sent_at ? <Badge>Sin enviar</Badge> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
