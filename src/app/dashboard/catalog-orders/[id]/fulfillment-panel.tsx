'use client';

import { useState } from 'react';
import { CreditCard, ExternalLink, Link2, Printer, RefreshCw, Truck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/api';
import {
  catalogOrdersService,
  type CatalogOrderDetail,
  type FulfillmentStatus,
} from '@/services/commercial/catalog-orders.service';
import { AR_PROVINCES, PAYMENT_METHOD_LABEL } from '@/services/storefront/storefront.service';

const PAYMENT_STATUS: Record<string, { label: string; variant: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  PENDING: { label: 'Pendiente', variant: 'warning' },
  IN_PROCESS: { label: 'En proceso', variant: 'warning' },
  APPROVED: { label: 'Pagado', variant: 'success' },
  REJECTED: { label: 'Rechazado', variant: 'danger' },
  CANCELLED: { label: 'Cancelado', variant: 'danger' },
  REFUNDED: { label: 'Devuelto', variant: 'neutral' },
};

const FULFILLMENT_LABEL: Record<FulfillmentStatus, string> = {
  PENDING: 'Por preparar',
  READY: 'Listo',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregado',
};

function FulfillmentPanel({
  order,
  onChange,
}: {
  order: CatalogOrderDetail;
  onChange: (order: CatalogOrderDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [carrier, setCarrier] = useState(order.shipping_carrier ?? '');
  const [tracking, setTracking] = useState(order.tracking_number ?? '');
  const [trackingUrl, setTrackingUrl] = useState(order.tracking_url ?? '');
  const [copied, setCopied] = useState(false);

  async function run(action: () => Promise<CatalogOrderDetail>) {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      onChange(next);
      setCarrier(next.shipping_carrier ?? '');
      setTracking(next.tracking_number ?? '');
      setTrackingUrl(next.tracking_url ?? '');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'No pudimos completar la acción.');
    } finally {
      setBusy(false);
    }
  }

  async function copyBuyerLink() {
    if (!order.public_token) return;
    const url = `${window.location.origin}/c/${order.catalog.slug}/pedido/${order.public_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  }

  const payment = PAYMENT_STATUS[order.payment_status] ?? PAYMENT_STATUS.PENDING;
  const isRejected = order.status === 'REJECTED';
  const ships = order.delivery_method !== 'PICKUP';
  const canLabel =
    order.delivery_method === 'SHIPPING' && Boolean(order.shipping_service) && !order.label_url && !isRejected;
  const address = order.shipping_address;

  const nextStatuses: FulfillmentStatus[] = ships
    ? ['READY', 'SHIPPED', 'DELIVERED']
    : ['READY', 'DELIVERED'];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>Pago y entrega</span>
          {order.public_token ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => void copyBuyerLink()}>
              <Link2 className="size-4" /> {copied ? 'Copiado' : 'Link de seguimiento'}
            </Button>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <CreditCard className="size-4 text-primary" /> {PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method}
          </p>
          <Badge variant={payment.variant}>{payment.label}</Badge>
          {order.mp_payment_id ? (
            <p className="text-xs text-muted-foreground">Pago Mercado Pago #{order.mp_payment_id}</p>
          ) : null}
          {!isRejected ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {order.payment_method === 'MERCADOPAGO' ? (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(() => catalogOrdersService.syncPayment(order.id))}>
                  <RefreshCw className="size-3.5" /> Verificar en Mercado Pago
                </Button>
              ) : null}
              {order.payment_status !== 'APPROVED' ? (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(() => catalogOrdersService.setPaymentStatus(order.id, 'APPROVED'))}>
                  Marcar como pagado
                </Button>
              ) : order.payment_method !== 'MERCADOPAGO' ? (
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => catalogOrdersService.setPaymentStatus(order.id, 'PENDING'))}>
                  Marcar como no pagado
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <Truck className="size-4 text-primary" /> {order.shipping_label ?? 'Retiro / a coordinar'}
          </p>
          <Badge variant={order.fulfillment_status === 'DELIVERED' ? 'success' : 'neutral'}>
            {FULFILLMENT_LABEL[order.fulfillment_status] ?? order.fulfillment_status}
          </Badge>
          {address ? (
            <p className="text-muted-foreground">
              {address.street} {address.number}
              {address.floor ? `, ${address.floor}` : ''} — {address.city}, {AR_PROVINCES[address.province] ?? address.province} (CP{' '}
              {address.postalCode})
            </p>
          ) : null}
          {order.customer_document ? (
            <p className="text-xs text-muted-foreground">DNI/CUIT: {order.customer_document}</p>
          ) : null}
          {order.label_url ? (
            <a href={order.label_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <Printer className="size-3.5" /> Imprimir etiqueta
            </a>
          ) : null}
          {order.tracking_url ? (
            <a href={order.tracking_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline">
              Seguimiento {order.tracking_number} <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>

        {!isRejected ? (
          <div className="space-y-3 border-t border-border pt-4 sm:col-span-2">
            {canLabel ? (
              <Button type="button" variant="lime" size="sm" disabled={busy} onClick={() => void run(() => catalogOrdersService.createShippingLabel(order.id))}>
                <Printer className="size-4" /> Generar etiqueta ({order.shipping_carrier})
              </Button>
            ) : null}
            {ships ? (
              <div className="grid gap-2 sm:grid-cols-3">
                <Input placeholder="Transportista" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
                <Input placeholder="N° de seguimiento" value={tracking} onChange={(e) => setTracking(e.target.value)} />
                <Input placeholder="Link de seguimiento (https://…)" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} />
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {nextStatuses.map((status) => (
                <Button
                  key={status}
                  type="button"
                  size="sm"
                  variant={order.fulfillment_status === status ? 'lime' : 'outline'}
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      catalogOrdersService.updateFulfillment(order.id, {
                        status,
                        carrier: carrier.trim() || undefined,
                        trackingNumber: tracking.trim() || undefined,
                        trackingUrl: trackingUrl.trim() || undefined,
                      }),
                    )
                  }
                >
                  {status === 'READY' && !ships ? 'Listo para retirar' : FULFILLMENT_LABEL[status]}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              El cliente ve estos cambios en su link de seguimiento.
            </p>
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive sm:col-span-2">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

export { FulfillmentPanel };
