'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Flame, RefreshCw, Wrench } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { REPAIR_STATUS_LABELS, REPAIR_STATUS_VARIANT, formatDate, orderNumber } from '@/lib/apple';
import { BENCH_LEVELS, benchVerdict, deviceLabel, type BenchLevel } from '@/lib/repairs';
import { cn } from '@/lib/utils';
import { repairsService, type RepairOrder } from '@/services/apple/apple.service';

const LEVEL_RANK: Record<BenchLevel, number> = { NOW: 0, SOON: 1, CAN_WAIT: 2, BLOCKED: 3, DONE: 4 };
const REFRESH_MS = 60_000;

function time(value: string | null): number {
  return value ? new Date(value).getTime() : Number.POSITIVE_INFINITY;
}

/**
 * "Mi banco": the open workshop queue ordered by what to attack first, using
 * the same triage the label QR card shows.
 */
export function TechnicianBench({ technicianName }: { technicianName: string }) {
  const [orders, setOrders] = useState<RepairOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await repairsService.list({ status: 'OPEN' });
      setOrders(result.orders);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos cargar el taller.');
    }
  }, []);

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

  const queue = useMemo(() => {
    const mine = technicianName.trim().toLowerCase();
    return (orders ?? [])
      .filter((order) => order.status !== 'READY')
      .filter((order) => !onlyMine || (order.technician_name ?? '').trim().toLowerCase() === mine)
      .map((order) => ({ order, verdict: benchVerdict(order) }))
      .sort(
        (a, b) =>
          LEVEL_RANK[a.verdict.level] - LEVEL_RANK[b.verdict.level] ||
          time(a.order.promised_at) - time(b.order.promised_at) ||
          time(a.order.received_at) - time(b.order.received_at),
      );
  }, [onlyMine, orders, technicianName]);

  const counts = useMemo(() => {
    const result: Record<BenchLevel, number> = { NOW: 0, SOON: 0, CAN_WAIT: 0, BLOCKED: 0, DONE: 0 };
    for (const { verdict } of queue) result[verdict.level] += 1;
    return result;
  }, [queue]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Wrench className="size-5" /> Mi banco</h2>
          <p className="text-sm text-muted-foreground">Equipos del taller ordenados por cuál atacar primero.</p>
        </div>
        <div className="flex items-center gap-2">
          <div data-tour="bench-filter" className="flex rounded-sm border border-border p-0.5 text-sm">
            <button type="button" onClick={() => setOnlyMine(false)} className={cn('rounded-sm px-3 py-1', !onlyMine && 'bg-primary/15 font-medium text-primary')}>Todos</button>
            <button type="button" onClick={() => setOnlyMine(true)} className={cn('rounded-sm px-3 py-1', onlyMine && 'bg-primary/15 font-medium text-primary')}>Míos</button>
          </div>
          <Button variant="ghost" size="icon" aria-label="Actualizar" onClick={() => void load()}><RefreshCw className="size-4" /></Button>
        </div>
      </div>

      <div data-tour="bench-counters" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(['NOW', 'SOON', 'CAN_WAIT', 'BLOCKED'] as const).map((level) => (
          <div key={level} className={cn('rounded-sm border p-3', BENCH_LEVELS[level].tone)}>
            <p className="text-2xl font-bold">{counts[level]}</p>
            <p className="text-xs font-medium">{BENCH_LEVELS[level].title}</p>
          </div>
        ))}
      </div>

      {/* The tour anchors to the first row (or the empty/loading message): the whole list is too tall. */}
      {error ? <p data-tour="bench-list" className="text-sm text-destructive">{error}</p> : null}
      {orders === null && !error ? <p data-tour="bench-list" className="text-sm text-muted-foreground">Cargando taller…</p> : null}
      {orders !== null && !queue.length ? (
        <p data-tour="bench-list" className="rounded-sm border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {onlyMine ? 'No tenés equipos asignados. Tomá uno desde su ficha con “Me la quedo”.' : 'No hay equipos pendientes en el taller.'}
        </p>
      ) : null}

      <ul className="space-y-2">
        {queue.map(({ order, verdict }, index) => (
          <li key={order.id} data-tour={index === 0 ? 'bench-list' : undefined}>
            <Link href={`/dashboard/repairs/${order.id}/ficha`} className="flex items-start gap-3 rounded-sm border border-border bg-card p-3 transition-colors hover:border-primary">
              <span className={cn('mt-0.5 shrink-0 rounded-sm border px-2 py-1 text-xs font-semibold', BENCH_LEVELS[verdict.level].tone)}>
                {BENCH_LEVELS[verdict.level].title}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{deviceLabel(order)}</span>
                  <span className="text-xs text-muted-foreground">{orderNumber(order.order_number)}</span>
                  {order.priority === 'URGENT' ? <Badge variant="danger"><Flame className="size-3" /> Urgente</Badge> : null}
                  <Badge variant={REPAIR_STATUS_VARIANT[order.status]}>{REPAIR_STATUS_LABELS[order.status]}</Badge>
                </span>
                <span className="block truncate text-sm">{order.reported_issue}</span>
                <span className="block text-xs text-muted-foreground">
                  {verdict.reasons[0]}
                  {order.technician_name ? ` · ${order.technician_name}` : ' · sin asignar'}
                  {order.promised_at ? ` · entrega ${formatDate(order.promised_at)}` : ''}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
