'use client';

import { useCallback, useEffect, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { MessageCircle, PackagePlus, ShoppingBasket, ShoppingCart, Smartphone, Store, Users } from 'lucide-react';

import { formatDate, orderNumber, trackingUrl, whatsappLink } from '@/lib/apple';
import { hasPermission, offersRepairs } from '@/lib/permissions';
import { daysBetween, deviceLabel } from '@/lib/repairs';
import { repairsService, type RepairOrder } from '@/services/apple/apple.service';
import { purchaseOrdersService } from '@/services/inventory/purchase-orders.service';
import type { AuthUser } from '@/types/auth';

const REFRESH_MS = 60_000;

function readySince(days: number): string {
  if (days <= 0) return 'listo hoy';
  return `listo hace ${days} ${days === 1 ? 'día' : 'días'}`;
}

function ActionTile({ href, icon: Icon, title, detail }: { href: string; icon: ComponentType<{ className?: string }>; title: string; detail: string }) {
  return (
    <Link href={href} className="flex flex-col gap-2 rounded-sm border border-border bg-card p-4 transition-colors hover:border-primary hover:bg-primary/5">
      <Icon className="size-7 text-primary" />
      <span className="text-base font-semibold">{title}</span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </Link>
  );
}

function RepairRow({ order, note, message }: { order: RepairOrder; note: string; message: string }) {
  const wa = whatsappLink(order.customer_phone, message);
  return (
    <li className="flex items-center gap-3 rounded-sm border border-border bg-card p-3">
      <Link href={`/dashboard/repairs/${order.id}`} className="min-w-0 flex-1 hover:underline">
        <span className="block font-medium">{order.customer_name} · {deviceLabel(order)}</span>
        <span className="block text-xs text-muted-foreground">{orderNumber(order.order_number)} · {note}</span>
      </Link>
      {wa ? (
        <a href={wa} target="_blank" rel="noreferrer" aria-label={`WhatsApp a ${order.customer_name}`} className="rounded-sm border border-border p-2 text-success hover:bg-success-bg">
          <MessageCircle className="size-4" />
        </a>
      ) : null}
    </li>
  );
}

/**
 * "Mostrador": the counter's day — big shortcuts for the frequent tasks plus
 * the phones waiting to be handed back or approved by their owners.
 */
export function FrontDeskHome({ user }: { user: AuthUser }) {
  const withRepairs = offersRepairs(user) && hasPermission(user, 'apple.repairs.read');
  const [ready, setReady] = useState<RepairOrder[] | null>(null);
  const [waiting, setWaiting] = useState<RepairOrder[] | null>(null);
  const canOrder = hasPermission(user, 'stock.receive') || hasPermission(user, 'stock.adjust');
  const [toOrder, setToOrder] = useState<{ parts: number; products: number } | null>(null);

  const load = useCallback(async () => {
    if (canOrder) {
      purchaseOrdersService
        .suggestions()
        .then((result) => setToOrder({ parts: result.part_requests.length, products: result.low_stock.length }))
        .catch(() => setToOrder(null));
    }
    if (!withRepairs) return;
    try {
      const [readyResult, waitingResult] = await Promise.all([
        repairsService.list({ status: 'READY' }),
        repairsService.list({ status: 'WAITING_APPROVAL' }),
      ]);
      setReady(readyResult.orders);
      setWaiting(waitingResult.orders);
    } catch {
      setReady([]);
      setWaiting([]);
    }
  }, [withRepairs, canOrder]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  const sellHref = user.company.businessVertical === 'APPLE' ? '/dashboard/apple/sell' : '/dashboard/sales/new';
  const actions = [
    withRepairs && hasPermission(user, 'apple.repairs.manage')
      ? { href: '/dashboard/repairs/new', icon: Smartphone, title: 'Recibir equipo', detail: 'Nueva orden de servicio técnico' }
      : null,
    hasPermission(user, 'sales.create') ? { href: sellHref, icon: ShoppingCart, title: 'Vender', detail: 'Venta de mostrador y cobro' } : null,
    hasPermission(user, 'stock.receive') || hasPermission(user, 'stock.adjust')
      ? { href: '/dashboard/stock/receipts/new', icon: PackagePlus, title: 'Ingresar mercadería', detail: 'Cargar lo que llegó del proveedor' }
      : null,
    hasPermission(user, 'clients.read') ? { href: '/dashboard/clients', icon: Users, title: 'Clientes', detail: 'Buscar o registrar un cliente' } : null,
  ].filter((action) => action !== null);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Store className="size-5" /> Mostrador</h2>
        <p className="text-sm text-muted-foreground">Lo que más se hace en el día, a un toque.</p>
      </div>

      <div data-tour="frontdesk-actions" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {actions.map((action) => <ActionTile key={action.href} {...action} />)}
      </div>

      {toOrder && toOrder.parts + toOrder.products > 0 ? (
        <Link
          href="/dashboard/stock/reorder"
          className="flex items-center gap-3 rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-warning hover:border-warning"
        >
          <ShoppingBasket className="size-5 shrink-0" />
          <span className="flex-1">
            Para pedir:{' '}
            {[
              toOrder.parts ? `${toOrder.parts} ${toOrder.parts === 1 ? 'repuesto de reparaciones' : 'repuestos de reparaciones'}` : null,
              toOrder.products ? `${toOrder.products} ${toOrder.products === 1 ? 'producto con stock bajo' : 'productos con stock bajo'}` : null,
            ]
              .filter(Boolean)
              .join(' y ')}
          </span>
          <span className="font-medium">Armar pedido →</span>
        </Link>
      ) : null}

      {withRepairs ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 data-tour="frontdesk-ready" className="text-sm font-semibold">Listos para entregar {ready ? `(${ready.length})` : ''}</h3>
            {ready && !ready.length ? <p className="text-sm text-muted-foreground">No hay equipos esperando retiro.</p> : null}
            <ul className="space-y-2">
              {(ready ?? []).map((order) => (
                <RepairRow
                  key={order.id}
                  order={order}
                  note={order.ready_at ? `${readySince(daysBetween(order.ready_at))} (${formatDate(order.ready_at)})` : 'listo para retirar'}
                  message={`Hola ${order.customer_name.split(' ')[0]}! Tu ${deviceLabel(order)} ya está listo para retirar. Orden ${orderNumber(order.order_number)}. ${trackingUrl(order.tracking_token)}`}
                />
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h3 data-tour="frontdesk-waiting" className="text-sm font-semibold">Esperando que el cliente apruebe {waiting ? `(${waiting.length})` : ''}</h3>
            {waiting && !waiting.length ? <p className="text-sm text-muted-foreground">Ningún presupuesto sin responder.</p> : null}
            <ul className="space-y-2">
              {(waiting ?? []).map((order) => (
                <RepairRow
                  key={order.id}
                  order={order}
                  note={`ingresó ${formatDate(order.received_at)} · recordale el presupuesto`}
                  message={`Hola ${order.customer_name.split(' ')[0]}! Te recordamos que el presupuesto de tu ${deviceLabel(order)} está esperando tu respuesta. Podés aprobarlo acá: ${trackingUrl(order.tracking_token)}`}
                />
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}
