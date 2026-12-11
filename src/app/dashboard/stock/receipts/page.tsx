'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Camera, PackagePlus } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuthSession } from '@/hooks/use-auth-session';
import { formatMoney } from '@/lib/format';
import { canSeeCosts, hasPermission } from '@/lib/permissions';
import { ApiError } from '@/services/api';
import { stockReceiptsService, type StockReceiptSummary } from '@/services/inventory/stock-receipts.service';

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export default function StockReceiptsPage() {
  const router = useRouter();
  const { user } = useAuthSession();
  const [receipts, setReceipts] = useState<StockReceiptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      stockReceiptsService
        .list({ search: search.trim() || undefined, status: status || undefined })
        .then((rows) => {
          if (!active) return;
          setReceipts(rows);
          setError(null);
        })
        .catch((reason: unknown) =>
          active && setError(reason instanceof ApiError ? reason.message : 'No se pudieron cargar los ingresos.'),
        )
        .finally(() => active && setLoading(false));
    }, search ? 300 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, status]);

  const ownerView = canSeeCosts(user);
  const canReceive = hasPermission(user, 'stock.receive') || hasPermission(user, 'stock.adjust');

  if (loading) return <LoadingState label="Cargando ingresos" />;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ingresos de mercadería</h1>
          <p className="mt-1 text-sm text-muted-foreground">Lo que llegó de cada proveedor, remito por remito.</p>
        </div>
        <div className="flex gap-2">
          {canReceive ? (
            <Link href="/dashboard/suppliers" className={buttonVariants({ variant: 'outline' })}>
              Proveedores
            </Link>
          ) : null}
          {canReceive ? (
            <Link href="/dashboard/stock/receipts/new" className={buttonVariants()}>
              <PackagePlus className="size-4" /> Ingresar mercadería
            </Link>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Historial</CardTitle>
          <CardDescription>Últimos 200 ingresos.</CardDescription>
          <div className="flex flex-col gap-2 pt-3 sm:flex-row">
            <Input
              placeholder="Buscar por número, remito, proveedor o producto"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="sm:max-w-sm"
            />
            <select
              className="h-10 rounded-sm border border-border bg-card px-3 text-sm text-foreground"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Estado"
            >
              <option value="">Todos</option>
              <option value="ACTIVE">Vigentes</option>
              <option value="VOIDED">Anulados</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {receipts.length === 0 ? (
            <ErrorState
              title={search || status ? 'Ningún ingreso coincide' : 'Todavía no hay ingresos'}
              description="Cada vez que llegue mercadería de un proveedor, cargala con Ingresar mercadería."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead>Remito</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead className="text-right">Productos</TableHead>
                  {ownerView ? <TableHead className="text-right">Total</TableHead> : null}
                  <TableHead>Cargó</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.map((receipt) => (
                  <TableRow
                    key={receipt.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/dashboard/stock/receipts/${receipt.id}`)}
                  >
                    <TableCell className="font-medium">
                      <Link href={`/dashboard/stock/receipts/${receipt.id}`}>{receipt.code}</Link>
                    </TableCell>
                    <TableCell>{dateFormat.format(new Date(receipt.created_at))}</TableCell>
                    <TableCell>{receipt.supplier?.name ?? '—'}</TableCell>
                    <TableCell>{receipt.document_number ?? '—'}</TableCell>
                    <TableCell>{receipt.warehouse.name}</TableCell>
                    <TableCell className="text-right">{receipt.item_count}</TableCell>
                    {ownerView ? (
                      <TableCell className="text-right">
                        {Number(receipt.total_cost ?? 0) > 0 ? formatMoney(receipt.total_cost) : '—'}
                      </TableCell>
                    ) : null}
                    <TableCell>{receipt.creator ? receipt.creator.first_name : '—'}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        {receipt.has_attachment ? (
                          <Camera className="size-4 text-muted-foreground" aria-label="Tiene foto del remito" />
                        ) : null}
                        {receipt.status === 'VOIDED' ? <Badge variant="danger">Anulado</Badge> : null}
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
