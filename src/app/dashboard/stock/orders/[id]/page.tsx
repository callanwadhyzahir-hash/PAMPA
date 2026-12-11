'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, MessageCircle, PackageCheck } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { orderNumber } from '@/lib/apple';
import { formatMoney, formatQuantity } from '@/lib/format';
import { canSeeCosts } from '@/lib/permissions';
import { ApiError } from '@/services/api';
import {
  PURCHASE_ORDER_STATUS_LABELS,
  PURCHASE_ORDER_STATUS_VARIANT,
  purchaseOrdersService,
  supplierOrderMessage,
  whatsappLink,
  type PurchaseOrder,
} from '@/services/inventory/purchase-orders.service';

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' });

type Arrival = { quantity: string; unitCost: string };

export default function PurchaseOrderPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando pedido" />}>
      <PurchaseOrderDetail />
    </Suspense>
  );
}

function PurchaseOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const [order, setOrder] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [receiving, setReceiving] = useState(false);
  const [arrivals, setArrivals] = useState<Record<string, Arrival>>({});
  const [documentNumber, setDocumentNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [received, setReceived] = useState<{ receipt: { id: string; code: string } | null } | null>(null);

  useEffect(() => {
    let active = true;
    purchaseOrdersService
      .get(id)
      .then((row) => active && setOrder(row))
      .catch((reason: unknown) => active && setError(messageOf(reason, 'No se pudo cargar el pedido.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  const ownerView = canSeeCosts(user);

  if (loading) return <LoadingState label="Cargando pedido" />;
  if (!order) {
    return (
      <main className="mx-auto w-full max-w-5xl p-5 sm:p-8">
        <ErrorState title="Pedido no encontrado" description={error ?? 'Puede que el link esté mal.'} />
      </main>
    );
  }

  const open = order.status === 'OPEN' || order.status === 'PARTIAL';
  const message = supplierOrderMessage(order, user?.company.name ?? 'nuestro local');
  const waLink = whatsappLink(order.supplier.phone, message);

  async function markSent() {
    if (!order || order.sent_at) return;
    try {
      setOrder(await purchaseOrdersService.markSent(order.id));
    } catch {
      // Not critical: the message was already opened.
    }
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setNotice('Mensaje copiado. Pegalo en el chat con el proveedor.');
      void markSent();
    } catch {
      setNotice('No se pudo copiar. Seleccioná el texto de abajo y copialo a mano.');
    }
  }

  function startReceiving() {
    if (!order) return;
    setArrivals(
      Object.fromEntries(
        order.items.map((item) => {
          const remaining = Math.max(Number(item.quantity) - Number(item.received_quantity), 0);
          return [item.id, { quantity: String(remaining), unitCost: '' }];
        }),
      ),
    );
    setReceiving(true);
  }

  async function receive() {
    if (!order) return;
    setError(null);
    const items = order.items
      .map((item) => ({ item, arrival: arrivals[item.id] }))
      .filter(({ arrival }) => arrival && Number(arrival.quantity) > 0)
      .map(({ item, arrival }) => ({
        itemId: item.id,
        quantity: Number(arrival.quantity),
        unitCost: item.product_id && arrival.unitCost !== '' ? Number(arrival.unitCost) : null,
      }));
    if (items.length === 0) return setError('Poné cuánto llegó de al menos un renglón.');
    setBusy(true);
    try {
      const result = await purchaseOrdersService.receive(order.id, {
        documentNumber: documentNumber.trim() || null,
        items,
      });
      setOrder(result.order);
      setReceived({ receipt: result.receipt });
      setReceiving(false);
      setDocumentNumber('');
    } catch (reason) {
      setError(messageOf(reason, 'No se pudo registrar lo que llegó.'));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      setOrder(await purchaseOrdersService.cancel(order.id));
    } catch (reason) {
      setError(messageOf(reason, 'No se pudo cancelar el pedido.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-5 sm:p-8">
      <div>
        <Link
          href="/dashboard/stock/orders"
          className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Pedidos
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Pedido {order.code}</h1>
          <Badge variant={PURCHASE_ORDER_STATUS_VARIANT[order.status]}>{PURCHASE_ORDER_STATUS_LABELS[order.status]}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {order.supplier.name} · entra en {order.warehouse.name} · {dateFormat.format(new Date(order.created_at))}
        </p>
      </div>

      {searchParams.get('created') === '1' && order.status === 'OPEN' && !order.sent_at ? (
        <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success-bg p-3 text-sm text-success">
          <CheckCircle2 className="size-4 shrink-0" /> Pedido armado. Ahora mandáselo al proveedor.
        </div>
      ) : null}
      {received ? (
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-success/30 bg-success-bg p-3 text-sm text-success">
          <CheckCircle2 className="size-4 shrink-0" />
          {received.receipt ? (
            <>
              Listo, entró al stock con el ingreso
              <Link className="font-medium underline" href={`/dashboard/stock/receipts/${received.receipt.id}`}>
                {received.receipt.code}
              </Link>
              .
            </>
          ) : (
            'Listo, quedó registrado.'
          )}{' '}
          Las reparaciones que esperaban estos repuestos ya figuran con el repuesto recibido.
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      {open ? (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Mandar el pedido</CardTitle>
            <CardDescription>
              {order.sent_at ? `Enviado el ${dateFormat.format(new Date(order.sent_at))}.` : 'Todavía no lo mandaste.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            <pre className="whitespace-pre-wrap rounded-sm border border-border bg-muted/40 p-3 font-sans text-sm">{message}</pre>
            <div className="flex flex-wrap gap-2">
              {waLink ? (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => void markSent()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-sm font-medium text-white hover:bg-[#1ebe5a]"
                >
                  <MessageCircle className="size-4" /> Enviar por WhatsApp
                </a>
              ) : null}
              <Button variant="outline" onClick={() => void copyMessage()}>
                <Copy className="size-4" /> Copiar mensaje
              </Button>
            </div>
            {!waLink ? (
              <p className="text-xs text-muted-foreground">
                El proveedor no tiene WhatsApp cargado.{' '}
                <Link className="text-primary hover:underline" href="/dashboard/suppliers">
                  Agregalo en Proveedores
                </Link>{' '}
                para mandarlo con un toque.
              </p>
            ) : null}
            {notice ? <p className="text-xs text-muted-foreground">{notice}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Renglones</CardTitle>
            {open && !receiving ? (
              <Button onClick={startReceiving}>
                <PackageCheck className="size-4" /> Llegó mercadería
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <ul className="divide-y divide-border">
            {order.items.map((item) => {
              const arrival = arrivals[item.id];
              const done = Number(item.received_quantity) >= Number(item.quantity);
              return (
                <li key={item.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {item.description}
                      {item.product_variant ? ` · ${item.product_variant.label}` : ''}
                      {!item.product_id ? <span className="ml-2 text-xs text-muted-foreground">(fuera del catálogo, no suma stock)</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Pedido {formatQuantity(item.quantity, item.product?.unit)} · llegó{' '}
                      {formatQuantity(item.received_quantity, item.product?.unit)}
                      {done ? ' ✓' : ''}
                    </p>
                    {item.repair_part_request.length ? (
                      <p className="text-xs text-muted-foreground">
                        Para:{' '}
                        {item.repair_part_request.map((request, index) => (
                          <span key={request.id}>
                            {index > 0 ? ', ' : ''}
                            <Link className="hover:underline" href={`/dashboard/repairs/${request.repair_order.id}`}>
                              {orderNumber(request.repair_order.order_number)} ({request.repair_order.customer_name})
                            </Link>
                          </span>
                        ))}
                      </p>
                    ) : null}
                  </div>
                  {receiving && arrival ? (
                    <div className="flex gap-2">
                      <label className="space-y-1 text-xs text-muted-foreground">
                        Llegó
                        <Input
                          className="w-20"
                          type="number"
                          min="0"
                          step="1"
                          value={arrival.quantity}
                          onChange={(event) =>
                            setArrivals((current) => ({ ...current, [item.id]: { ...arrival, quantity: event.target.value } }))
                          }
                        />
                      </label>
                      {item.product_id ? (
                        <label className="space-y-1 text-xs text-muted-foreground">
                          Costo unitario
                          <Input
                            className="w-32"
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder={ownerView && item.product?.cost ? `Hoy ${formatMoney(item.product.cost)}` : 'Opcional'}
                            value={arrival.unitCost}
                            onChange={(event) =>
                              setArrivals((current) => ({ ...current, [item.id]: { ...arrival, unitCost: event.target.value } }))
                            }
                          />
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {receiving ? (
            <div className="mt-4 space-y-3 rounded-lg border border-border p-3">
              <p className="text-sm text-muted-foreground">
                Poné cuánto llegó de cada renglón (0 si no vino). Si cargás el costo, pasa a ser el costo del producto; lo ve sólo el dueño.
              </p>
              <Input
                value={documentNumber}
                maxLength={60}
                placeholder="N° de remito o factura (opcional)"
                onChange={(event) => setDocumentNumber(event.target.value)}
              />
              <div className="flex gap-2">
                <Button disabled={busy} onClick={() => void receive()}>
                  {busy ? 'Guardando…' : 'Confirmar lo que llegó'}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setReceiving(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {order.receipts.length ? (
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Ingresos de este pedido</CardTitle>
          </CardHeader>
          <CardContent className="pt-3 text-sm">
            <ul className="space-y-1">
              {order.receipts.map((receipt) => (
                <li key={receipt.id}>
                  <Link className="text-primary hover:underline" href={`/dashboard/stock/receipts/${receipt.id}`}>
                    {receipt.code}
                  </Link>{' '}
                  · {dateFormat.format(new Date(receipt.created_at))}
                  {receipt.status === 'VOIDED' ? ' · anulado' : ''}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {open && !receiving ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">
            ¿No lo van a mandar? Cancelalo: los repuestos de reparaciones vuelven a &quot;Para pedir&quot;.
          </p>
          <Button variant="outline" disabled={busy} onClick={() => void cancel()}>
            Cancelar pedido
          </Button>
        </div>
      ) : null}
    </main>
  );
}

function messageOf(reason: unknown, fallback: string) {
  if (reason instanceof ApiError || reason instanceof Error) return reason.message;
  return fallback;
}
