'use client';

import { useEffect, useState } from 'react';
import { PackageSearch, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/api';
import type { RepairPartRequest } from '@/services/apple/apple.service';
import { productsService, type Product } from '@/services/catalog/products.service';
import { purchaseOrdersService } from '@/services/inventory/purchase-orders.service';

const STATUS: Record<string, { label: string; variant: 'warning' | 'info' | 'success' | 'default' }> = {
  PENDING: { label: 'Falta pedir', variant: 'warning' },
  ORDERED: { label: 'Pedido', variant: 'info' },
  ARRIVED: { label: 'Llegó', variant: 'success' },
};

type Props = {
  repairId: string;
  requests: RepairPartRequest[];
  canManage: boolean;
  closed: boolean;
  /** Called after a change so the parent can refresh (e.g. the bench verdict). */
  onChange?: (requests: RepairPartRequest[]) => void;
};

/**
 * Parts the repair is waiting for. The technician notes them here; the
 * front desk orders them from "Para pedir" and receiving the order marks
 * them as arrived.
 */
export function PartRequestsCard({ repairId, requests: initial, canManage, closed, onChange }: Props) {
  const [requests, setRequests] = useState(initial);
  const [text, setText] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [product, setProduct] = useState<Product | null>(null);
  const [results, setResults] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const term = text.trim();
    if (product || term.length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      productsService
        .list({ search: term, isActive: true, limit: 6 })
        .then((page) => active && setResults(page.items.filter((item) => item.tracks_stock)))
        .catch(() => active && setResults([]));
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [text, product]);

  const visibleResults = !product && text.trim().length >= 2 ? results : [];

  function update(next: RepairPartRequest[]) {
    setRequests(next);
    onChange?.(next);
  }

  async function add() {
    setError(null);
    const description = product ? null : text.trim();
    if (!product && (!description || description.length < 2)) {
      return setError('Elegí el repuesto de la lista o escribí cuál es.');
    }
    setBusy(true);
    try {
      const created = await purchaseOrdersService.requestPart(repairId, {
        productId: product?.id ?? null,
        description,
        quantity: Number(quantity) > 0 ? Number(quantity) : 1,
      });
      update([...requests, created]);
      setText('');
      setQuantity('1');
      setProduct(null);
      setResults([]);
    } catch (reason) {
      setError(reason instanceof ApiError || reason instanceof Error ? reason.message : 'No se pudo anotar el repuesto.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(request: RepairPartRequest) {
    setError(null);
    setBusy(true);
    try {
      await purchaseOrdersService.cancelPartRequest(repairId, request.id);
      update(requests.filter((item) => item.id !== request.id));
    } catch (reason) {
      setError(reason instanceof ApiError || reason instanceof Error ? reason.message : 'No se pudo quitar el repuesto.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" data-tour="part-requests">
      {requests.length ? (
        <ul className="divide-y divide-border rounded-sm border border-border text-sm">
          {requests.map((request) => {
            const status = STATUS[request.status] ?? { label: request.status, variant: 'default' as const };
            const order = request.purchase_order_item?.purchase_order;
            return (
              <li key={request.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate">
                    {Number(request.quantity)} × {request.description}
                  </span>
                  {order ? (
                    <span className="block text-xs text-muted-foreground">
                      {order.code} · {order.supplier.name}
                    </span>
                  ) : null}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <Badge variant={status.variant}>{status.label}</Badge>
                  {canManage && !closed && request.status === 'PENDING' ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${request.description}`}
                      disabled={busy}
                      onClick={() => void remove(request)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No falta ningún repuesto.</p>
      )}

      {canManage && !closed ? (
        <div className="space-y-2">
          <div className="relative flex gap-2">
            <Input
              className="flex-1"
              value={product ? product.name : text}
              placeholder="¿Qué repuesto falta? (buscá o escribilo)"
              onChange={(event) => {
                setProduct(null);
                setText(event.target.value);
              }}
            />
            <Input
              className="w-16"
              type="number"
              min={1}
              value={quantity}
              aria-label="Cantidad"
              onChange={(event) => setQuantity(event.target.value)}
            />
            <Button type="button" variant="outline" disabled={busy} onClick={() => void add()}>
              <PackageSearch className="size-4" /> Anotar
            </Button>
            {visibleResults.length ? (
              <ul className="absolute top-full z-10 mt-1 w-full divide-y divide-border rounded-sm border border-border bg-card shadow-lg">
                {visibleResults.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-secondary/50"
                      onClick={() => {
                        setProduct(item);
                        setResults([]);
                      }}
                    >
                      <span>{item.name}</span>
                      <span className="text-muted-foreground">stock {Number(item.total_stock)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Queda en &quot;Para pedir&quot;. Cuando llegue, la orden se marca sola. Si no está en el catálogo, escribilo igual.
          </p>
        </div>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
