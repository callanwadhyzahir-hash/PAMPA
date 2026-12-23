'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Banknote, Pencil, Plus } from 'lucide-react';

import { LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { isEditableWholesale, saleBalance } from '@/lib/sales/sale-balance';
import { saleStatusLabel } from '@/lib/sales-presentation';
import {
  paymentsService,
  salesService,
  type Sale,
} from '@/services/commercial/sales.service';

type View = 'pending' | 'all';

const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'pending', label: 'Por cobrar' },
  { value: 'all', label: 'Todas' },
];

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'BANK_TRANSFER', label: 'Transferencia' },
  { value: 'DEBIT_CARD', label: 'Débito' },
  { value: 'CREDIT_CARD', label: 'Crédito' },
  { value: 'OTHER', label: 'Otro' },
];

export default function WholesalePage() {
  const { user } = useAuthSession();
  const can = (permission: string) =>
    user?.permissions.includes(permission) ?? false;
  const [view, setView] = useState<View>('pending');
  const [pending, setPending] = useState<Sale[]>([]);
  const [all, setAll] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [collecting, setCollecting] = useState<Sale | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [saving, setSaving] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        salesService.list({ wholesale: true, pending: true }),
        salesService.list({ wholesale: true }),
      ]).then(([pendingRows, allRows]) => {
        setPending(pendingRows);
        setAll(allRows);
      }),
    [],
  );

  useEffect(() => {
    load()
      .catch((reason: unknown) => setError(message(reason)))
      .finally(() => setLoading(false));
  }, [load]);

  async function collect(event: FormEvent) {
    event.preventDefault();
    if (!collecting) return;
    setSaving(true);
    setPaymentError(null);
    try {
      await paymentsService.create(collecting.id, {
        items: [{ method, amount: Number(amount) }],
      });
    } catch (reason) {
      setPaymentError(message(reason));
      setSaving(false);
      return;
    }
    const rest = saleBalance(collecting) - Number(amount);
    setNotice(
      `Cobraste ${currency(amount)} de ${saleLabel(collecting)}. ${
        rest > 0 ? `Quedan ${currency(rest)} por cobrar.` : 'Quedó saldada.'
      }`,
    );
    setCollecting(null);
    setSaving(false);
    await load().catch((reason: unknown) => setError(message(reason)));
  }

  if (loading) return <LoadingState label="Cargando ventas mayoristas" />;

  const owed = pending.reduce((sum, sale) => sum + saleBalance(sale), 0);
  const debtors = new Set(pending.map((sale) => sale.client_id)).size;
  const rows = view === 'pending' ? pending : all;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Venta mayorista
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Entregás ahora y cobrás después, en uno o varios pagos.
          </p>
        </div>
        {can('sales.create') ? (
          <Link
            href="/dashboard/wholesale/new"
            className={buttonVariants({ variant: 'default' })}
          >
            <Plus className="size-4" aria-hidden />
            Nueva venta mayorista
          </Link>
        ) : null}
      </div>
      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl border border-success/30 bg-success-bg p-3 text-sm">
          {notice}
        </p>
      ) : null}
      <Card>
        <CardContent className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-5">
          <span className="text-sm text-muted-foreground">Te deben</span>
          <span className="text-2xl font-semibold tabular-nums">
            {currency(owed)}
          </span>
          {debtors > 0 ? (
            <span className="text-sm text-muted-foreground">
              {debtors === 1 ? '1 cliente' : `${debtors} clientes`} ·{' '}
              {pending.length === 1 ? '1 venta' : `${pending.length} ventas`}
            </span>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 pt-5">
          <div className="flex gap-1" role="group" aria-label="Ver ventas">
            {VIEWS.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                aria-pressed={view === option.value}
                variant={view === option.value ? 'default' : 'outline'}
                onClick={() => setView(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              {view === 'pending'
                ? 'No hay ventas mayoristas por cobrar.'
                : 'Todavía no hay ventas mayoristas.'}
            </p>
          ) : null}
          <ul className="divide-y">
            {rows.map((sale) => {
              const balance = saleBalance(sale);
              const open = ['CONFIRMED', 'PARTIALLY_PAID'].includes(sale.status);
              return (
                <li
                  key={sale.id}
                  className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm ${
                    sale.status === 'CANCELLED' ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {clientName(sale)}
                      <Badge variant={sale.status === 'PAID' ? 'success' : 'info'}>
                        {saleStatusLabel(sale.status)}
                      </Badge>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {saleLabel(sale)} ·{' '}
                      {new Date(sale.sale_date).toLocaleDateString('es-AR')} ·{' '}
                      {sale.sale_item
                        .map(
                          (item) =>
                            `${Number(item.quantity)}× ${item.product_name}${item.variant_label ? ` ${item.variant_label}` : ''}`,
                        )
                        .join(', ')}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold">
                      {open ? `Debe ${currency(balance)}` : currency(sale.total)}
                    </p>
                    {open && balance !== Number(sale.total) ? (
                      <p className="text-xs text-muted-foreground">
                        de {currency(sale.total)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {open && can('payments.create') ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setCollecting(sale);
                          setAmount(String(balance));
                          setMethod('CASH');
                          setPaymentError(null);
                          setNotice(null);
                        }}
                      >
                        <Banknote className="size-3.5" aria-hidden />
                        Cobrar
                      </Button>
                    ) : null}
                    {isEditableWholesale(sale) && can('sales.update') ? (
                      <Link
                        href={`/dashboard/wholesale/${sale.id}/edit`}
                        className={buttonVariants({
                          variant: 'outline',
                          size: 'sm',
                        })}
                      >
                        <Pencil className="size-3.5" aria-hidden />
                        Modificar
                      </Link>
                    ) : null}
                    <Link
                      href={`/dashboard/sales/${sale.id}`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      Ver / imprimir
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(collecting)}
        onOpenChange={(next) => !next && !saving && setCollecting(null)}
      >
        <DialogContent>
          {collecting ? (
            <form className="space-y-4" onSubmit={collect}>
              <DialogHeader>
                <DialogTitle>Cobrar a {clientName(collecting)}</DialogTitle>
                <DialogDescription>
                  {saleLabel(collecting)} · debe{' '}
                  {currency(saleBalance(collecting))}. Si paga una parte, el
                  resto queda pendiente.
                </DialogDescription>
              </DialogHeader>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Importe</span>
                <Input
                  required
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={saleBalance(collecting)}
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              <div
                className="flex flex-wrap gap-1"
                role="radiogroup"
                aria-label="Medio de pago"
              >
                {PAYMENT_METHODS.map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    role="radio"
                    aria-checked={method === option.value}
                    variant={method === option.value ? 'default' : 'outline'}
                    onClick={() => setMethod(option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              {paymentError ? (
                <p className="text-sm text-destructive">{paymentError}</p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setCollecting(null)}
                >
                  Volver
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Procesando' : 'Cobrar'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function clientName(sale: Sale) {
  return (
    sale.client?.business_name ||
    [sale.client?.first_name, sale.client?.last_name]
      .filter(Boolean)
      .join(' ') ||
    'Cliente'
  );
}

function saleLabel(sale: Sale) {
  return `VTA-${String(sale.sale_number).padStart(8, '0')}`;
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
    : 'No se pudo completar la operación.';
}
