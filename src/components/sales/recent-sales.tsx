'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RotateCcw, Undo2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { paymentMethodLabel, saleStatusLabel } from '@/lib/sales-presentation';
import {
  paymentsService,
  salesService,
  type Sale,
} from '@/services/commercial/sales.service';

const RECENT_LIMIT = 8;
const SURCHARGE_CODE = 'PAMPA-RECARGO';

type Action = { kind: 'void' | 'payment' | 'collect'; sale: Sale };

const completedPayments = (sale: Sale) =>
  sale.payment.filter((payment) => payment.status === 'COMPLETED');

const balanceOf = (sale: Sale) =>
  Number(
    (
      Number(sale.total) -
      completedPayments(sale).reduce((sum, row) => sum + Number(row.total), 0)
    ).toFixed(2),
  );

/** Units with IMEI and repair charges are sold from their own screens. */
const isCorrectable = (sale: Sale) =>
  sale.sale_item.every(
    (item) =>
      !item.device_id &&
      (item.product_code === SURCHARGE_CODE ||
        !item.product_code.startsWith('PAMPA-')),
  );

/** Last sales of the shop, to undo a wrong charge without leaving the POS. */
export function RecentSales({
  refreshKey,
  paymentMethods,
  cartEmpty,
  prepareCorrection,
}: {
  /** Changes whenever a sale is made, to reload the list. */
  refreshKey: number;
  paymentMethods: Array<{ value: string; label: string }>;
  cartEmpty: boolean;
  /** Loads what the cart needs; the returned function fills it. */
  prepareCorrection: (sale: Sale) => Promise<() => void>;
}) {
  const { user } = useAuthSession();
  const can = (permission: string) =>
    user?.permissions.includes(permission) ?? false;
  const canRead = can('sales.read');
  const [sales, setSales] = useState<Sale[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('CASH');
  const [correct, setCorrect] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      salesService
        .list({ limit: RECENT_LIMIT })
        .then((rows) => setSales(rows.slice(0, RECENT_LIMIT))),
    [],
  );

  useEffect(() => {
    if (!canRead) return;
    load().catch(() => setError('No se pudieron cargar las últimas ventas.'));
  }, [canRead, load, refreshKey]);

  if (!canRead) return null;

  function start(kind: Action['kind'], sale: Sale) {
    setAction({ kind, sale });
    setReason('Mal cobro');
    setMethod('CASH');
    setCorrect(false);
    setError(null);
    setNotice(null);
  }

  async function run() {
    if (!action) return;
    const { kind, sale } = action;
    setSaving(true);
    setError(null);
    try {
      if (kind === 'collect') {
        await paymentsService.create(sale.id, {
          items: [{ method, amount: balanceOf(sale) }],
        });
        setNotice(`${saleLabel(sale)} cobrada.`);
      } else {
        // Loaded before undoing anything: if it fails, the sale stays as is.
        const fillCart = correct ? await prepareCorrection(sale) : null;
        for (const payment of completedPayments(sale)) {
          await paymentsService.cancel(payment.id, reason.trim());
        }
        if (kind === 'void') {
          await salesService.cancel(sale.id, reason.trim());
          setNotice(`${saleLabel(sale)} anulada: el stock volvió al depósito.`);
        } else {
          setNotice(`Cobro de ${saleLabel(sale)} anulado: quedó sin pagar.`);
        }
        fillCart?.();
      }
      setAction(null);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      // Also after a failure: a payment may already have been undone.
      const rows = await salesService
        .list({ limit: RECENT_LIMIT })
        .catch(() => null);
      if (rows) {
        setSales(rows.slice(0, RECENT_LIMIT));
        // Retrying must not undo the same payment twice.
        setAction((current) => {
          const fresh = rows.find((row) => row.id === current?.sale.id);
          return current && fresh ? { ...current, sale: fresh } : current;
        });
      }
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Últimas ventas</h2>
          <Link
            href="/dashboard/sales"
            className="text-sm font-medium text-primary hover:underline"
          >
            Ver todas
          </Link>
        </div>
        {notice ? (
          <p className="rounded-xl border border-success/30 bg-success-bg p-3 text-sm">
            {notice}
          </p>
        ) : null}
        {error && !action ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : null}
        {sales.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay ventas.</p>
        ) : null}
        <ul className="divide-y">
          {sales.map((sale) => {
            const paid = completedPayments(sale);
            const settled = !['DRAFT', 'CANCELLED'].includes(sale.status);
            const canVoid =
              settled &&
              can('sales.cancel') &&
              (paid.length === 0 || can('payments.refund'));
            return (
              <li
                key={sale.id}
                className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm ${
                  sale.status === 'CANCELLED' ? 'opacity-60' : ''
                }`}
              >
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <Link
                      href={`/dashboard/sales/${sale.id}`}
                      className="hover:underline"
                    >
                      {saleLabel(sale)}
                    </Link>
                    <Badge
                      variant={sale.status === 'PAID' ? 'success' : 'info'}
                    >
                      {saleStatusLabel(sale.status)}
                    </Badge>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {new Date(sale.sale_date).toLocaleString('es-AR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                    {' · '}
                    {sale.sale_item
                      .filter((item) => item.product_code !== SURCHARGE_CODE)
                      .map(
                        (item) =>
                          `${Number(item.quantity)}× ${item.product_name}${item.variant_label ? ` ${item.variant_label}` : ''}`,
                      )
                      .join(', ')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums">
                    {currency(sale.total)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {paid
                      .flatMap((payment) => payment.payment_item)
                      .map((item) => paymentMethodLabel(item.payment_method))
                      .join(' + ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['CONFIRMED', 'PARTIALLY_PAID'].includes(sale.status) &&
                  can('payments.create') ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => start('collect', sale)}
                    >
                      Cobrar
                    </Button>
                  ) : null}
                  {paid.length > 0 && can('payments.refund') ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => start('payment', sale)}
                    >
                      <Undo2 className="size-3.5" aria-hidden />
                      Anular cobro
                    </Button>
                  ) : null}
                  {canVoid ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:text-destructive"
                      onClick={() => start('void', sale)}
                    >
                      <RotateCcw className="size-3.5" aria-hidden />
                      Anular venta
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>

      <Dialog
        open={Boolean(action)}
        onOpenChange={(next) => !next && !saving && setAction(null)}
      >
        <DialogContent>
          {action ? (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void run();
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {action.kind === 'void'
                    ? 'Anular venta'
                    : action.kind === 'payment'
                      ? 'Anular cobro'
                      : 'Cobrar venta'}{' '}
                  {saleLabel(action.sale)}
                </DialogTitle>
                <DialogDescription>
                  {action.kind === 'void'
                    ? `Se anulan la venta y sus cobros por ${currency(action.sale.total)}, y los productos vuelven al stock. Queda registrada como cancelada.`
                    : action.kind === 'payment'
                      ? 'Se anula el cobro y la venta queda sin pagar, para volver a cobrarla. El stock no cambia.'
                      : `Saldo a cobrar: ${currency(balanceOf(action.sale))}. No se agrega recargo: si pasa a crédito, anulá la venta y cobrala de nuevo.`}
                </DialogDescription>
              </DialogHeader>
              {action.kind === 'collect' ? (
                <div
                  className="flex flex-wrap gap-1"
                  role="radiogroup"
                  aria-label="Medio de pago"
                >
                  {paymentMethods.map((option) => (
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
              ) : (
                <label className="block space-y-1.5 text-sm font-medium">
                  <span>Motivo</span>
                  <Input
                    required
                    minLength={3}
                    maxLength={1000}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              )}
              {action.kind === 'void' && isCorrectable(action.sale) ? (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4"
                    checked={correct}
                    disabled={!cartEmpty}
                    onChange={(event) => setCorrect(event.target.checked)}
                  />
                  <span>
                    Volver a cargar los productos en la caja para corregirla
                    {cartEmpty
                      ? ''
                      : ' (terminá o vaciá primero la venta actual)'}
                  </span>
                </label>
              ) : null}
              {error ? (
                <p className="text-sm text-destructive">{error}</p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setAction(null)}
                >
                  Volver
                </Button>
                <Button
                  type="submit"
                  variant={action.kind === 'collect' ? 'default' : 'destructive'}
                  disabled={saving}
                >
                  {saving
                    ? 'Procesando'
                    : action.kind === 'collect'
                      ? 'Cobrar'
                      : 'Anular'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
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
