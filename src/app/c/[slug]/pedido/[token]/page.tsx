'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MessageCircle,
  Package,
  PackageCheck,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/format';
import { StorefrontApiError } from '@/lib/storefront-api';
import { buildOrderWhatsAppMessage, buildWhatsAppUrl, normalizeWhatsappDigits } from '@/lib/whatsapp';
import {
  AR_PROVINCES,
  PAYMENT_METHOD_LABEL,
  storefrontService,
  type PublicOrder,
} from '@/services/storefront/storefront.service';

import { useCatalog } from '../../_lib/catalog-context';

const PAYMENT_STATUS: Record<string, { label: string; tone: string }> = {
  PENDING: { label: 'Pago pendiente', tone: 'bg-warning-bg text-warning' },
  IN_PROCESS: { label: 'Pago en proceso', tone: 'bg-warning-bg text-warning' },
  APPROVED: { label: 'Pagado', tone: 'bg-success-bg text-success' },
  REJECTED: { label: 'Pago rechazado', tone: 'bg-destructive-bg text-destructive' },
  CANCELLED: { label: 'Pago cancelado', tone: 'bg-destructive-bg text-destructive' },
  REFUNDED: { label: 'Pago devuelto', tone: 'bg-secondary text-foreground' },
};

export default function StorefrontOrderPage() {
  return (
    <Suspense fallback={<LoadingState label="Buscando tu pedido" />}>
      <OrderView />
    </Suspense>
  );
}

function OrderView() {
  const params = useParams<{ slug: string; token: string }>();
  const searchParams = useSearchParams();
  const { catalog } = useCatalog();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(
    () =>
      storefrontService
        .getOrder(params.slug, params.token)
        .then((result) => {
          setOrder(result);
          return result;
        })
        .catch(() => {
          setNotFound(true);
          return null;
        }),
    [params.slug, params.token],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void load().finally(() => setLoading(false)), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  // Coming back from Mercado Pago the webhook may land a few seconds later:
  // poll briefly while the payment is still pending.
  const fromPayment = searchParams.get('payment_id') || searchParams.get('collection_id');
  useEffect(() => {
    if (!order || order.payment.method !== 'MERCADOPAGO') return;
    if (order.payment.status === 'APPROVED' || !fromPayment) return;
    let attempts = 0;
    const interval = window.setInterval(() => {
      attempts += 1;
      void load();
      if (attempts >= 6) window.clearInterval(interval);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [order, fromPayment, load]);

  // Keep the page in sync while the seller works on the order (accept, payment, shipping).
  useEffect(() => {
    if (!order) return;
    const finished =
      order.status === 'REJECTED' || order.status === 'CANCELLED' || order.fulfillment.status === 'DELIVERED';
    if (finished) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [order, load]);

  async function pay() {
    setPaying(true);
    setPayError(null);
    try {
      const { paymentUrl } = await storefrontService.retryPayment(params.slug, params.token);
      window.location.assign(paymentUrl);
    } catch (reason) {
      setPayError(reason instanceof StorefrontApiError ? reason.message : 'No pudimos generar el pago.');
      setPaying(false);
    }
  }

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      // Clipboard blocked — the value is visible anyway.
    }
  }

  if (loading) return <LoadingState label="Buscando tu pedido" />;
  if (notFound || !order) {
    return <ErrorState title="Pedido no encontrado" description="Revisá el link que recibiste." />;
  }

  const paymentStatus = PAYMENT_STATUS[order.payment.status] ?? PAYMENT_STATUS.PENDING;
  const rejected = order.status === 'REJECTED' || order.status === 'CANCELLED';
  const paid = order.payment.status === 'APPROVED';
  const accepted = order.status === 'ACCEPTED';
  const isNew = searchParams.get('nuevo') === '1';
  const whatsappDigits = normalizeWhatsappDigits(order.whatsapp);
  const whatsappUrl = whatsappDigits
    ? buildWhatsAppUrl(
        whatsappDigits,
        buildOrderWhatsAppMessage({
          companyName: catalog?.displayName ?? 'la tienda',
          orderNumber: order.orderNumber,
          items: order.items,
          total: order.total,
          customerName: order.customerName,
        }),
      )
    : null;

  const steps = [
    { key: 'received', label: 'Pedido recibido', done: true, icon: Package },
    { key: 'accepted', label: 'Confirmado por el comercio', done: accepted, icon: ShieldCheck },
    {
      key: 'paid',
      label: order.payment.method === 'TO_AGREE' ? 'Pago a coordinar' : 'Pago confirmado',
      done: paid,
      icon: CreditCard,
    },
    {
      key: 'shipped',
      label: order.delivery.method === 'PICKUP' ? 'Listo para retirar' : 'Enviado',
      done: ['READY', 'SHIPPED', 'DELIVERED'].includes(order.fulfillment.status) &&
        (order.delivery.method === 'PICKUP' || order.fulfillment.status !== 'READY'),
      icon: Truck,
    },
    { key: 'delivered', label: 'Entregado', done: order.fulfillment.status === 'DELIVERED', icon: PackageCheck },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
      <div className="flex flex-col items-center gap-2 text-center">
        {rejected ? (
          <XCircle className="size-14 text-destructive" aria-hidden="true" />
        ) : paid || accepted ? (
          <CheckCircle2 className="size-14 text-success" aria-hidden="true" />
        ) : (
          <Clock className="size-14 text-warning" aria-hidden="true" />
        )}
        <h1 className="text-lg font-semibold">
          {rejected
            ? 'El comercio canceló este pedido'
            : order.fulfillment.status === 'DELIVERED'
              ? '¡Pedido entregado!'
              : paid
                ? '¡Gracias por tu compra!'
                : accepted
                  ? 'El comercio confirmó tu pedido'
                  : isNew
                ? '¡Recibimos tu pedido!'
                : 'Estado de tu pedido'}
        </h1>
        <p className="text-sm text-muted-foreground">
          Pedido <span className="font-medium text-foreground">{order.orderNumber}</span> ·{' '}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${paymentStatus.tone}`}>
            {paymentStatus.label}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">Guardá este link para seguir tu pedido.</p>
      </div>

      {!rejected ? (
        <ol className="grid grid-cols-5 gap-1">
          {steps.map((step) => (
            <li key={step.key} className="flex flex-col items-center gap-1 text-center">
              <span
                className={`flex size-8 items-center justify-center rounded-full ${
                  step.done ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
                }`}
              >
                <step.icon className="size-4" aria-hidden="true" />
              </span>
              <span className={`text-[11px] ${step.done ? 'font-medium' : 'text-muted-foreground'}`}>{step.label}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {order.payment.canPayOnline ? (
        <div className="space-y-2 rounded-xl border border-primary/40 bg-primary/5 p-4">
          <p className="text-sm font-medium">
            {order.payment.status === 'IN_PROCESS'
              ? 'Tu pago se está procesando. Si pagaste en efectivo, puede demorar hasta 48 hs hábiles.'
              : order.payment.status === 'REJECTED'
                ? 'El pago fue rechazado. Podés intentar con otro medio.'
                : 'Tu pedido está reservado. Completá el pago para confirmarlo.'}
          </p>
          {order.payment.status !== 'IN_PROCESS' ? (
            <Button type="button" variant="lime" className="w-full" disabled={paying} onClick={() => void pay()}>
              {paying ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
              Pagar {formatMoney(order.total)} con Mercado Pago
            </Button>
          ) : null}
          {payError ? <p className="text-sm text-destructive">{payError}</p> : null}
        </div>
      ) : null}

      {order.payment.transfer && !rejected ? (
        <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
          <p className="font-medium">Transferí {formatMoney(order.total)} a:</p>
          {[
            ['Alias', order.payment.transfer.alias],
            ['CBU/CVU', order.payment.transfer.cbu],
            ['Titular', order.payment.transfer.holder],
            ['Banco', order.payment.transfer.bank],
          ]
            .filter((row): row is [string, string] => Boolean(row[1]))
            .map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{label}</span>
                <button
                  type="button"
                  onClick={() => void copy(value, label)}
                  className="flex items-center gap-1.5 font-mono text-sm hover:text-primary"
                >
                  {value}
                  {label === 'Alias' || label === 'CBU/CVU' ? (
                    copied === label ? <CheckCircle2 className="size-3.5 text-success" /> : <Copy className="size-3.5" />
                  ) : null}
                </button>
              </div>
            ))}
          <p className="text-xs text-muted-foreground">
            Enviá el comprobante por WhatsApp indicando el pedido {order.orderNumber}.
          </p>
        </div>
      ) : null}

      <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
        {order.items.map((item, index) => (
          <div key={index} className="flex justify-between gap-2">
            <span>
              {Number(item.quantity)} × {item.productName}
              {item.variantLabel ? ` (${item.variantLabel})` : ''}
            </span>
            <span className="shrink-0">{formatMoney(item.subtotal)}</span>
          </div>
        ))}
        {order.tradeIn ? (
          <div className="flex justify-between gap-2">
            <span>
              {order.tradeIn.mode === 'SELL' ? 'Te compramos' : 'Entregás en canje'}: {order.tradeIn.model}{' '}
              {order.tradeIn.capacity}
              <span className="block text-xs text-muted-foreground">
                {order.tradeIn.conditionLabel} · batería {order.tradeIn.batteryLabel} · sujeto a revisión en el local
              </span>
            </span>
            <span className="shrink-0 text-success">
              {order.tradeIn.mode === 'SELL' ? '' : '− '}
              {formatMoney(order.tradeIn.valueArs)}
            </span>
          </div>
        ) : null}
        <div className="space-y-1 border-t border-border pt-2">
          {Number(order.discount) > 0 ? (
            <div className="flex justify-between text-success">
              <span>Descuento</span>
              <span>− {formatMoney(order.discount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>Envío</span>
            <span>{Number(order.shippingCost) > 0 ? formatMoney(order.shippingCost) : 'Gratis'}</span>
          </div>
          <div className="flex justify-between font-semibold">
            <span>Total</span>
            <span>{formatMoney(order.total)}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 rounded-xl border border-border p-4 text-sm">
          <p className="font-medium">Entrega</p>
          <p className="text-muted-foreground">{order.delivery.label ?? 'A coordinar'}</p>
          {order.delivery.address ? (
            <p className="text-muted-foreground">
              {order.delivery.address.street} {order.delivery.address.number}
              {order.delivery.address.floor ? `, ${order.delivery.address.floor}` : ''} — {order.delivery.address.city},{' '}
              {AR_PROVINCES[order.delivery.address.province] ?? order.delivery.address.province} ({order.delivery.address.postalCode})
            </p>
          ) : null}
          {order.delivery.pickup?.address ? (
            <p className="text-muted-foreground">{order.delivery.pickup.address}</p>
          ) : null}
          {order.delivery.pickup?.instructions ? (
            <p className="text-xs text-muted-foreground">{order.delivery.pickup.instructions}</p>
          ) : null}
          {order.fulfillment.trackingNumber ? (
            <p className="pt-1">
              Seguimiento{order.fulfillment.carrier ? ` (${order.fulfillment.carrier})` : ''}:{' '}
              {order.fulfillment.trackingUrl ? (
                <a
                  href={order.fulfillment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  {order.fulfillment.trackingNumber} <ExternalLink className="size-3" />
                </a>
              ) : (
                <span className="font-medium">{order.fulfillment.trackingNumber}</span>
              )}
            </p>
          ) : null}
        </div>
        <div className="space-y-1 rounded-xl border border-border p-4 text-sm">
          <p className="font-medium">Pago</p>
          <p className="text-muted-foreground">{PAYMENT_METHOD_LABEL[order.payment.method]}</p>
          <p className="text-muted-foreground">{paymentStatus.label}</p>
        </div>
      </div>

      {whatsappUrl ? (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          Hablar con el comercio por WhatsApp
        </a>
      ) : null}
      <Link href={`/c/${params.slug}`} className="block text-center text-sm text-primary hover:underline">
        Seguir comprando
      </Link>
    </div>
  );
}
