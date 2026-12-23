'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Banknote, Pencil, Printer } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { WholesaleReceipt } from '@/components/wholesale/wholesale-receipt';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  saleStatusLabel,
  snapshotText,
} from '@/lib/sales-presentation';
import { isEditableWholesale } from '@/lib/sales/sale-balance';
import { ApiError } from '@/services/api';
import {
  paymentsService,
  salesService,
  type Sale,
} from '@/services/commercial/sales.service';
import { formatQuantity } from '@/lib/format';
import { useUsdRate } from '@/components/apple/hooks';
import { WarrantyPanel } from '@/components/apple/warranty-panel';
import {
  EMPTY_TRADE_IN,
  TradeInFields,
  toTradeInInput,
  tradeInError,
  type TradeInState,
} from '@/components/apple/trade-in-fields';

export default function SaleDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuthSession();
  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const [tradeIn, setTradeIn] = useState<TradeInState>(EMPTY_TRADE_IN);
  const isApple = user?.company.businessVertical === 'APPLE';
  const { rate } = useUsdRate();
  const [autoPrintWarranty, setAutoPrintWarranty] = useState(false);

  useEffect(() => {
    // Coming from the device POS with "imprimir garantía": print it right away.
    const timer = window.setTimeout(() => {
      setAutoPrintWarranty(
        new URLSearchParams(window.location.search).get('print') === 'warranty',
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setSale(await salesService.get(params.id));
    } catch (reason) {
      setError(message(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function confirm() {
    if (!window.confirm('¿Confirmar la venta y descontar stock?')) return;
    setSaving(true);
    setError(null);
    try {
      setSale(await salesService.confirm(params.id));
    } catch (reason) {
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  }

  async function cancel() {
    const reason = window.prompt('Motivo de cancelación');
    if (!reason) return;
    setSaving(true);
    setError(null);
    try {
      setSale(await salesService.cancel(params.id, reason));
    } catch (reasonValue) {
      setError(message(reasonValue));
    } finally {
      setSaving(false);
    }
  }

  async function fiscalize(forceOutcome: 'APPROVED' | 'REJECTED') {
    setSaving(true);
    setError(null);
    try {
      await salesService.fiscalize(params.id, forceOutcome);
      await load();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    const isTradeIn = method === 'TRADE_IN';
    if (isTradeIn) {
      const problem = tradeInError(tradeIn);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      await paymentsService.create(params.id, {
        items: [
          isTradeIn
            ? {
                method,
                amount: Number(tradeIn.amount),
                tradeIn: toTradeInInput(tradeIn),
              }
            : {
                method,
                amount: Number(amount),
                reference: reference || undefined,
              },
        ],
      });
      setPaymentOpen(false);
      setAmount('');
      setTradeIn(EMPTY_TRADE_IN);
      await load();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  }

  if (loading && !sale) return <LoadingState label="Cargando venta" />;
  if (!sale) {
    return (
      <ErrorState
        title="Venta no disponible"
        description={error ?? 'Venta no encontrada.'}
      />
    );
  }

  const paid = sale.payment
    .filter((payment) => payment.status === 'COMPLETED')
    .reduce((sum, payment) => sum + Number(payment.total), 0);
  const balance = Math.max(0, Number(sale.total) - paid);
  const canConfirm =
    sale.status === 'DRAFT' &&
    (user?.permissions.includes('sales.create') ?? false);
  const canCancel =
    ['CONFIRMED', 'PARTIALLY_PAID', 'PAID'].includes(sale.status) &&
    (user?.permissions.includes('sales.cancel') ?? false);
  const canPay =
    ['CONFIRMED', 'PARTIALLY_PAID'].includes(sale.status) &&
    (user?.permissions.includes('payments.create') ?? false);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <Link
            href={sale.is_wholesale ? '/dashboard/wholesale' : '/dashboard/sales'}
            className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {sale.is_wholesale ? 'Venta mayorista' : 'Ventas'}
          </Link>
          <p className="text-sm text-muted-foreground">
            VTA-{sale.sale_number.toString().padStart(8, '0')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Detalle de venta
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {saleClientName(sale)} ·{' '}
            {new Date(sale.sale_date).toLocaleString('es-AR', {
              dateStyle: 'short',
              timeStyle: 'short',
            })}
          </p>
          <p className="text-sm text-muted-foreground">
            {sale.branch.name} · {sale.warehouse.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canConfirm ? (
            <Button disabled={saving} onClick={() => void confirm()}>
              Confirmar venta
            </Button>
          ) : null}
          {canPay ? (
            <Button
              variant="outline"
              onClick={() => {
                setAmount(balance.toFixed(2));
                setPaymentOpen(true);
              }}
            >
              <Banknote className="size-4" />
              Registrar pago
            </Button>
          ) : null}
          {isEditableWholesale(sale) &&
          user?.permissions.includes('sales.update') ? (
            <Link
              href={`/dashboard/wholesale/${sale.id}/edit`}
              className={buttonVariants({ variant: 'outline' })}
            >
              <Pencil className="size-4" aria-hidden />
              Modificar pedido
            </Link>
          ) : null}
          {sale.invoice ? (
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" />
              Imprimir
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              variant="destructive"
              disabled={saving}
              onClick={() => void cancel()}
            >
              Cancelar
            </Button>
          ) : null}
        </div>
      </div>
      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-4">
        <Metric label="Total" value={currency(sale.total)} />
        <Metric label="Pagado" value={currency(String(paid))} />
        <Metric label="Saldo" value={currency(String(balance))} />
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Estado</p>
            <Badge className="mt-2" variant="info">
              {saleStatusLabel(sale.status)}
            </Badge>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Ítems</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead>Cantidad</TableHead>
                {sale.is_wholesale ? (
                  <>
                    <TableHead>Precio mayorista</TableHead>
                    <TableHead>Venta al público</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead>Precio (sin IVA)</TableHead>
                    <TableHead>Descuento</TableHead>
                  </>
                )}
                <TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sale.sale_item.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    {item.product_name}
                    {item.variant_label ? ` · ${item.variant_label}` : ''}
                    <span className="block text-xs text-muted-foreground">
                      {item.product_code === 'PAMPA-SIN-CARGAR'
                        ? 'Sin cargar en el catálogo'
                        : item.product_code}
                    </span>
                  </TableCell>
                  <TableCell>
                    {formatQuantity(item.quantity, item.product.unit)}
                  </TableCell>
                  {sale.is_wholesale ? (
                    <>
                      <TableCell>
                        {currency(
                          String(Number(item.subtotal) / Number(item.quantity)),
                        )}
                      </TableCell>
                      <TableCell>
                        {item.resale_price ? currency(item.resale_price) : '—'}
                      </TableCell>
                      <TableCell>{currency(item.subtotal)}</TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell>{currency(item.unit_price)}</TableCell>
                      <TableCell>{item.discount_percent}%</TableCell>
                      <TableCell>{currency(item.total)}</TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="ml-auto mt-4 max-w-xs space-y-1 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>{currency(sale.subtotal)}</span>
            </div>
            {!sale.is_wholesale && Number(sale.discount_total) > 0 ? (
              <div className="flex justify-between text-muted-foreground">
                <span>Descuentos</span>
                <span>-{currency(sale.discount_total)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-muted-foreground">
              <span>IVA</span>
              <span>{currency(sale.tax_total)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1 font-semibold">
              <span>Total</span>
              <span>{currency(sale.total)}</span>
            </div>
          </div>
        </CardContent>
      </Card>
      {isApple &&
      sale.status !== 'DRAFT' &&
      sale.sale_item.some((item) => item.device_id) ? (
        <WarrantyPanel
          key={`${sale.id}-${sale.status}`}
          saleId={sale.id}
          autoPrint={autoPrintWarranty}
        />
      ) : null}
      {sale.invoice ? (
        <>
          {sale.invoice.fiscal_provider === 'MOCK' ? (
            <InternalReceiptNotice sale={sale} />
          ) : (
            <InvoiceView sale={sale} saving={saving} onFiscalize={fiscalize} />
          )}
          <SaleReceiptPrintSheet sale={sale} />
        </>
      ) : null}
      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent
          className={
            method === 'TRADE_IN'
              ? 'max-h-[92vh] overflow-y-auto sm:max-w-2xl'
              : undefined
          }
        >
          <form onSubmit={pay}>
            <DialogHeader>
              <DialogTitle>Registrar pago</DialogTitle>
              <DialogDescription>
                Saldo actual: {currency(String(balance))}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <label className="space-y-1.5 text-sm font-medium">
                <span>Método</span>
                <select
                  className="h-8 w-full rounded-lg border bg-background px-2.5 text-sm"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}
                >
                  <option value="CASH">Efectivo</option>
                  <option value="BANK_TRANSFER">Transferencia bancaria</option>
                  <option value="DEBIT_CARD">Tarjeta de débito</option>
                  <option value="CREDIT_CARD">Tarjeta de crédito</option>
                  <option value="MERCADO_PAGO_MANUAL">
                    Mercado Pago manual
                  </option>
                  {isApple ? (
                    <option value="TRADE_IN">
                      Equipo en parte de pago (canje)
                    </option>
                  ) : null}
                  <option value="OTHER">Otro</option>
                </select>
              </label>
              {method === 'TRADE_IN' ? (
                <TradeInFields
                  value={tradeIn}
                  onChange={setTradeIn}
                  rate={rate}
                />
              ) : null}
              <label
                className={`space-y-1.5 text-sm font-medium ${method === 'TRADE_IN' ? 'hidden' : ''}`}
              >
                <span>Importe</span>
                <Input
                  required={method !== 'TRADE_IN'}
                  type="number"
                  min="0.01"
                  max={balance}
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              <label
                className={`space-y-1.5 text-sm font-medium ${method === 'TRADE_IN' ? 'hidden' : ''}`}
              >
                <span>Referencia</span>
                <Input
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                />
              </label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPaymentOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Registrando' : 'Registrar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}

const FISCAL_STATUS_LABEL: Record<string, string> = {
  NOT_REQUESTED: 'Sin solicitar',
  PENDING: 'Pendiente',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  ERROR: 'Error',
};

const FISCAL_STATUS_VARIANT: Record<
  string,
  'default' | 'success' | 'warning' | 'danger' | 'info'
> = {
  NOT_REQUESTED: 'default',
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  ERROR: 'danger',
};

function fiscalDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('es-AR');
}

function InvoiceView({
  sale,
  saving,
  onFiscalize,
}: {
  sale: Sale;
  saving: boolean;
  onFiscalize: (forceOutcome: 'APPROVED' | 'REJECTED') => void;
}) {
  const invoice = sale.invoice!;
  const isSimulated = invoice.fiscal_provider === 'MOCK';
  const canFiscalize = invoice.fiscal_status === 'NOT_REQUESTED';
  const companyName =
    snapshotText(invoice.company_snapshot, 'legal_name') ??
    snapshotText(invoice.company_snapshot, 'name') ??
    'Empresa';
  const companyTaxId = snapshotText(invoice.company_snapshot, 'tax_id');
  const companyEmail = snapshotText(invoice.company_snapshot, 'email');
  const companyPhone = snapshotText(invoice.company_snapshot, 'phone');
  const clientPersonName = invoice.client_snapshot
    ? [
        snapshotText(invoice.client_snapshot, 'first_name'),
        snapshotText(invoice.client_snapshot, 'last_name'),
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  const clientBusinessName = snapshotText(
    invoice.client_snapshot,
    'business_name',
  );
  const clientName = invoice.client_snapshot
    ? clientBusinessName || clientPersonName || 'Cliente'
    : 'Consumidor final';
  const clientTaxId = snapshotText(invoice.client_snapshot, 'tax_id');
  return (
    // On-screen fiscal status card for staff. Not what "Imprimir" prints —
    // that's SaleReceiptPrintSheet, a portaled, fully isolated copy (see
    // below), so this card is print:hidden to avoid printing it twice
    // alongside the whole dashboard page around it.
    <section className="print:hidden rounded-xl border bg-white p-6 text-gray-900">
      {isSimulated ? (
        <div className="mb-4 rounded-lg border border-destructive bg-red-50 p-3 text-center text-sm font-semibold text-destructive">
          NO VÁLIDA FISCALMENTE — MODO SIMULACIÓN
        </div>
      ) : null}
      <div className="border-b pb-4 text-center">
        <p className="text-xs font-semibold tracking-wide">
          {invoice.document_label}
        </p>
        <h2 className="mt-2 text-xl font-semibold">{invoice.internal_number}</h2>
      </div>
      <div className="grid gap-4 py-4 text-sm sm:grid-cols-2">
        <div>
          <p className="font-medium">Empresa</p>
          <p className="mt-1 text-gray-500">{companyName}</p>
          {companyTaxId ? (
            <p className="text-gray-500">CUIT: {companyTaxId}</p>
          ) : null}
          {companyEmail ? (
            <p className="text-gray-500">{companyEmail}</p>
          ) : null}
          {companyPhone ? (
            <p className="text-gray-500">{companyPhone}</p>
          ) : null}
        </div>
        <div>
          <p className="font-medium">Cliente</p>
          <p className="mt-1 text-gray-500">{clientName}</p>
          {clientTaxId ? (
            <p className="text-gray-500">
              CUIT/documento: {clientTaxId}
            </p>
          ) : null}
        </div>
      </div>
      <dl className="ml-auto grid max-w-sm grid-cols-2 gap-x-6 gap-y-1 border-t pt-4 text-sm">
        <dt className="text-gray-500">Subtotal</dt>
        <dd className="text-right">{currency(sale.subtotal)}</dd>
        <dt className="text-gray-500">Descuentos</dt>
        <dd className="text-right">{currency(sale.discount_total)}</dd>
        <dt className="text-gray-500">Impuestos</dt>
        <dd className="text-right">{currency(sale.tax_total)}</dd>
        <dt className="pt-2 text-base font-semibold">Total</dt>
        <dd className="pt-2 text-right text-base font-semibold">
          {currency(sale.total)}
        </dd>
      </dl>
      <div className="mt-4 border-t pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">Estado fiscal</p>
          <Badge variant={FISCAL_STATUS_VARIANT[invoice.fiscal_status]}>
            {FISCAL_STATUS_LABEL[invoice.fiscal_status] ?? invoice.fiscal_status}
          </Badge>
          {isSimulated ? (
            <Badge variant="warning">Simulado</Badge>
          ) : null}
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <dt className="text-gray-500">CAE</dt>
          <dd>{invoice.cae ?? '—'}</dd>
          <dt className="text-gray-500">Vencimiento CAE</dt>
          <dd>{fiscalDate(invoice.cae_expiration)}</dd>
          <dt className="text-gray-500">Punto de venta</dt>
          <dd>{invoice.point_of_sale ?? '—'}</dd>
          <dt className="text-gray-500">Comprobante fiscal</dt>
          <dd>
            {invoice.voucher_type_code && invoice.invoice_number
              ? `${invoice.voucher_type_code}-${invoice.invoice_number}`
              : '—'}
          </dd>
        </dl>
        {invoice.fiscal_status === 'REJECTED' ||
        invoice.fiscal_status === 'ERROR' ? (
          <p className="mt-3 rounded-lg border border-destructive bg-red-50 p-2 text-sm text-destructive">
            {invoice.arca_error_message ?? 'La fiscalización no pudo completarse.'}
          </p>
        ) : null}
        {canFiscalize ? (
          <div className="mt-4 flex flex-wrap gap-2 print:hidden">
            <Button disabled={saving} onClick={() => onFiscalize('APPROVED')}>
              Fiscalizar (simular aprobación)
            </Button>
            <Button
              variant="destructive"
              disabled={saving}
              onClick={() => onFiscalize('REJECTED')}
            >
              Fiscalizar (simular rechazo)
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

// The actual content of "Imprimir": a self-contained copy of the receipt,
// portaled straight onto document.body (see #sale-receipt-print in
// globals.css) so window.print() only ever outputs this — never the
// dashboard chrome, buttons, or tables around it. Uses static Tailwind
// colors throughout (never the theme's semantic tokens), so it can't go
// invisible printing from dark mode the way a themed component could.
// While electronic invoicing (ARCA) is not enabled, sales only get an internal,
// non-fiscal receipt: show it plainly instead of the fiscal simulation tools.
function InternalReceiptNotice({ sale }: { sale: Sale }) {
  const invoice = sale.invoice!;
  return (
    <Card className="print:hidden">
      <CardContent className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">Comprobante interno {invoice.internal_number}</p>
          <p className="text-muted-foreground">
            No válido como factura. La facturación electrónica con ARCA estará disponible próximamente.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function SaleReceiptPrintSheet({ sale }: { sale: Sale }) {
  const invoice = sale.invoice;
  if (!invoice) return null;

  const isSimulated = invoice.fiscal_provider === 'MOCK';
  const companyName =
    snapshotText(invoice.company_snapshot, 'legal_name') ??
    snapshotText(invoice.company_snapshot, 'name') ??
    'Empresa';
  const companyTaxId = snapshotText(invoice.company_snapshot, 'tax_id');
  const companyEmail = snapshotText(invoice.company_snapshot, 'email');
  const companyPhone = snapshotText(invoice.company_snapshot, 'phone');
  const clientPersonName = invoice.client_snapshot
    ? [
        snapshotText(invoice.client_snapshot, 'first_name'),
        snapshotText(invoice.client_snapshot, 'last_name'),
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  const clientBusinessName = snapshotText(invoice.client_snapshot, 'business_name');
  const clientName = invoice.client_snapshot
    ? clientBusinessName || clientPersonName || 'Cliente'
    : 'Consumidor final';
  const clientTaxId = snapshotText(invoice.client_snapshot, 'tax_id');

  if (typeof document === 'undefined') return null;

  if (sale.is_wholesale) {
    return createPortal(
      <div
        id="sale-receipt-print"
        className="hidden bg-white p-6 text-gray-900 print:block"
      >
        <WholesaleReceipt sale={sale} />
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      id="sale-receipt-print"
      className="hidden bg-white p-6 text-gray-900 print:block"
    >
      {isSimulated ? (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-center text-sm font-semibold text-red-600">
          NO VÁLIDA FISCALMENTE — MODO SIMULACIÓN
        </div>
      ) : null}
      <div className="border-b border-gray-300 pb-4 text-center">
        <p className="text-xs font-semibold tracking-wide">
          {invoice.document_label}
        </p>
        <h2 className="mt-2 text-xl font-semibold">{invoice.internal_number}</h2>
      </div>
      <div className="grid grid-cols-2 gap-4 py-4 text-sm">
        <div>
          <p className="font-medium">Empresa</p>
          <p className="mt-1 text-gray-600">{companyName}</p>
          {companyTaxId ? <p className="text-gray-600">CUIT: {companyTaxId}</p> : null}
          {companyEmail ? <p className="text-gray-600">{companyEmail}</p> : null}
          {companyPhone ? <p className="text-gray-600">{companyPhone}</p> : null}
        </div>
        <div>
          <p className="font-medium">Cliente</p>
          <p className="mt-1 text-gray-600">{clientName}</p>
          {clientTaxId ? (
            <p className="text-gray-600">CUIT/documento: {clientTaxId}</p>
          ) : null}
        </div>
      </div>
      <table className="w-full border-t border-gray-300 text-sm">
        <thead>
          <tr className="border-b border-gray-300 text-left text-gray-600">
            <th className="py-2 font-medium">Producto</th>
            <th className="py-2 font-medium">Cant.</th>
            <th className="py-2 text-right font-medium">Precio</th>
            <th className="py-2 text-right font-medium">Desc.</th>
            <th className="py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.sale_item.map((item) => (
            <tr key={item.id} className="border-b border-gray-100">
              <td className="py-2">
                {item.product_name}
                {item.variant_label ? ` · ${item.variant_label}` : ''}
              </td>
              <td className="py-2">
                {formatQuantity(item.quantity, item.product.unit)}
              </td>
              <td className="py-2 text-right">{currency(item.unit_price)}</td>
              <td className="py-2 text-right">{item.discount_percent}%</td>
              <td className="py-2 text-right">{currency(item.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto grid max-w-sm grid-cols-2 gap-x-6 gap-y-1 border-t border-gray-300 pt-4 text-sm">
        <dt className="text-gray-600">Subtotal</dt>
        <dd className="text-right">{currency(sale.subtotal)}</dd>
        <dt className="text-gray-600">Descuentos</dt>
        <dd className="text-right">{currency(sale.discount_total)}</dd>
        <dt className="text-gray-600">Impuestos</dt>
        <dd className="text-right">{currency(sale.tax_total)}</dd>
        <dt className="pt-2 text-base font-semibold">Total</dt>
        <dd className="pt-2 text-right text-base font-semibold">
          {currency(sale.total)}
        </dd>
      </dl>
      <div className="mt-4 border-t border-gray-300 pt-4 text-sm">
        <p className="font-medium">
          Estado fiscal:{' '}
          {FISCAL_STATUS_LABEL[invoice.fiscal_status] ?? invoice.fiscal_status}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
          <dt className="text-gray-600">CAE</dt>
          <dd>{invoice.cae ?? '—'}</dd>
          <dt className="text-gray-600">Vencimiento CAE</dt>
          <dd>{fiscalDate(invoice.cae_expiration)}</dd>
          <dt className="text-gray-600">Punto de venta</dt>
          <dd>{invoice.point_of_sale ?? '—'}</dd>
          <dt className="text-gray-600">Comprobante fiscal</dt>
          <dd>
            {invoice.voucher_type_code && invoice.invoice_number
              ? `${invoice.voucher_type_code}-${invoice.invoice_number}`
              : '—'}
          </dd>
        </dl>
      </div>
    </div>,
    document.body,
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-semibold">{value}</p>
      </CardContent>
    </Card>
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
      : 'No se pudo completar la operación.';
}

function saleClientName(sale: Sale) {
  if (!sale.client) return 'Consumidor final';
  return (
    sale.client.business_name ??
    ([sale.client.first_name, sale.client.last_name].filter(Boolean).join(' ') ||
      sale.client.code)
  );
}
