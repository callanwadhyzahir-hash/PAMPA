'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Search, ShieldCheck, Wrench } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { EmptyState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuthSession } from '@/hooks/use-auth-session';
import { REPAIR_STATUS_FLOW, REPAIR_STATUS_LABELS, REPAIR_STATUS_VARIANT, ars, daysSince, formatDate, orderNumber } from '@/lib/apple';
import { repairsService, type RepairOrder } from '@/services/apple/apple.service';

const OPEN_STATUSES = ['RECEIVED', 'DIAGNOSING', 'WAITING_APPROVAL', 'WAITING_PARTS', 'IN_REPAIR', 'READY'];

export default function RepairsPage() {
  const router = useRouter();
  const { user } = useAuthSession();
  const [orders, setOrders] = useState<RepairOrder[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState('OPEN');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const canManage = user?.permissions.includes('apple.repairs.manage') ?? false;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await repairsService.list({ status, search: query });
      setOrders(result.orders);
      setCounts(result.counts);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [status, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const openCount = OPEN_STATUSES.reduce((sum, key) => sum + (counts[key] ?? 0), 0);
  const tabs = [
    { value: 'OPEN', label: 'Abiertas', count: openCount },
    ...REPAIR_STATUS_FLOW.map((value) => ({ value, label: REPAIR_STATUS_LABELS[value], count: counts[value] ?? 0 })),
    { value: 'CANCELLED', label: 'Canceladas', count: counts.CANCELLED ?? 0 },
    { value: '', label: 'Todas', count: undefined },
  ];

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <SectionTitle size="page" eyebrow="Apple / Servicio técnico" title="Órdenes de servicio" description="Recepción con checklist, presupuesto, repuestos, avisos por WhatsApp y seguimiento online para tu cliente." />
        {canManage ? (
          <Button variant="lime" nativeButton={false} render={<Link href="/dashboard/apple/repairs/new" />}>
            <Plus className="size-4" /> Nueva orden
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${status === tab.value ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              {tab.label}
              {tab.count ? <span className="ml-1.5 rounded-full bg-secondary px-1.5 text-xs">{tab.count}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cliente, teléfono, IMEI, modelo o N.º" />
        </div>
      </div>

      {error ? <Notice>{error}</Notice> : null}

      {loading && !orders.length ? (
        <LoadingState label="Cargando órdenes" />
      ) : !orders.length ? (
        <EmptyState icon={<Wrench className="size-5" />} title="No hay órdenes con este filtro" description={canManage ? 'Registrá el ingreso de un equipo con “Nueva orden”.' : undefined} />
      ) : (
        <div className="overflow-x-auto rounded-sm border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Orden</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Equipo / falla</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Promesa</TableHead>
                <TableHead className="text-right">Importe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => {
                const open = OPEN_STATUSES.includes(order.status);
                const overdue = open && order.status !== 'READY' && order.promised_at && new Date(order.promised_at) < new Date();
                const amount = order.final_amount ?? order.estimate_amount;
                return (
                  <TableRow key={order.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/apple/repairs/${order.id}`)}>
                    <TableCell>
                      <span className="font-medium">{orderNumber(order.order_number)}</span>
                      <span className="block text-xs text-muted-foreground">{formatDate(order.received_at)} · {daysSince(order.received_at)} d</span>
                    </TableCell>
                    <TableCell>
                      {order.customer_name}
                      <span className="block text-xs text-muted-foreground">{order.customer_phone ?? ''}</span>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <span className="flex items-center gap-1">
                        {order.device_model}
                        {order.is_warranty ? <ShieldCheck className="size-3.5 text-success" aria-label="Garantía" /> : null}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{order.reported_issue}</span>
                    </TableCell>
                    <TableCell><Badge variant={REPAIR_STATUS_VARIANT[order.status]}>{REPAIR_STATUS_LABELS[order.status]}</Badge></TableCell>
                    <TableCell className={overdue ? 'text-destructive' : 'text-muted-foreground'}>
                      {order.promised_at ? formatDate(order.promised_at) : '—'}
                      {overdue ? <span className="block text-xs">Atrasada</span> : null}
                    </TableCell>
                    <TableCell className="text-right">{order.is_warranty && !amount ? 'Garantía' : ars(amount)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </PageContainer>
  );
}
