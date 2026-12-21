'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlarmClock, Flame, MessageSquareWarning, PackageCheck, Plus, Search, ShieldCheck, Wrench } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { EmptyState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuthSession } from '@/hooks/use-auth-session';
import { DeviceThumb } from '@/components/repairs/device-thumb';
import { REPAIR_STATUS_FLOW, REPAIR_STATUS_LABELS, REPAIR_STATUS_VARIANT, ars, daysSince, formatDate, orderNumber } from '@/lib/apple';
import { APPROVAL_LABELS, PICKUP_WARNING_DAYS, deviceLabel } from '@/lib/repairs';
import { repairsService, type RepairOrder } from '@/services/apple/apple.service';

type Alert = 'overdue' | 'pickup' | 'approval' | 'urgent' | null;

function isOverdue(order: RepairOrder) {
  return OPEN_STATUSES.includes(order.status) && order.status !== 'READY' && !!order.promised_at && new Date(order.promised_at) < new Date();
}

function waitsPickup(order: RepairOrder) {
  return order.status === 'READY' && !!order.ready_at && daysSince(order.ready_at) >= PICKUP_WARNING_DAYS;
}

const OPEN_STATUSES = ['RECEIVED', 'DIAGNOSING', 'WAITING_APPROVAL', 'WAITING_PARTS', 'IN_REPAIR', 'READY'];

export default function RepairsPage() {
  const router = useRouter();
  const { user } = useAuthSession();
  const [orders, setOrders] = useState<RepairOrder[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState('OPEN');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [alert, setAlert] = useState<Alert>(null);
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

  const alerts = [
    { key: 'urgent' as const, label: 'Urgentes', icon: Flame, test: (o: RepairOrder) => o.priority === 'URGENT' && OPEN_STATUSES.includes(o.status) },
    { key: 'overdue' as const, label: 'Atrasadas', icon: AlarmClock, test: isOverdue },
    { key: 'approval' as const, label: 'Presupuesto sin respuesta', icon: MessageSquareWarning, test: (o: RepairOrder) => o.status === 'WAITING_APPROVAL' },
    { key: 'pickup' as const, label: `Listas hace +${PICKUP_WARNING_DAYS} días`, icon: PackageCheck, test: waitsPickup },
  ].map((item) => ({ ...item, count: orders.filter(item.test).length }));
  const activeAlert = alerts.find((item) => item.key === alert);
  const visible = activeAlert ? orders.filter(activeAlert.test) : orders;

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
        <SectionTitle size="page" eyebrow="Servicio técnico" title="Órdenes de servicio" description="Ingreso con checklist y patrón, presupuesto que el cliente aprueba online, seña, repuestos, avisos por WhatsApp y seguimiento." />
        {canManage ? (
          <Button variant="lime" nativeButton={false} render={<Link href="/dashboard/repairs/new" />}>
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

      {alerts.some((item) => item.count) ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {alerts.map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              type="button"
              disabled={!count}
              onClick={() => setAlert(alert === key ? null : key)}
              className={`flex items-center justify-between rounded-sm border px-3 py-2.5 text-left text-sm transition-colors disabled:opacity-50 ${alert === key ? 'border-primary bg-primary/10' : count ? 'border-warning/40 bg-warning/5 hover:border-warning' : 'border-border'}`}
            >
              <span className="flex items-center gap-2"><Icon className="size-4" /> {label}</span>
              <span className="font-semibold">{count}</span>
            </button>
          ))}
        </div>
      ) : null}

      {error ? <Notice>{error}</Notice> : null}

      {loading && !orders.length ? (
        <LoadingState label="Cargando órdenes" />
      ) : !visible.length ? (
        <EmptyState icon={<Wrench className="size-5" />} title="No hay órdenes con este filtro" description={canManage ? 'Registrá el ingreso de un equipo con “Nueva orden”.' : undefined} />
      ) : (
        <>
        <ul className="space-y-2 md:hidden">
          {visible.map((order) => {
            const overdue = isOverdue(order);
            const pickup = waitsPickup(order);
            const amount = order.final_amount ?? order.estimate_amount;
            return (
              <li key={order.id}>
                <Link href={`/dashboard/repairs/${order.id}`} className="block rounded-sm border border-border bg-card p-3 transition-colors active:bg-muted/50">
                  <div className="flex items-start gap-3">
                    <DeviceThumb brand={order.device_brand} model={order.device_model} className="size-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1 font-medium leading-tight">
                          <span className="break-words">{deviceLabel(order)}</span>
                          {order.is_warranty ? <ShieldCheck className="size-3.5 shrink-0 text-success" aria-label="Garantía" /> : null}
                        </span>
                        <Badge variant={REPAIR_STATUS_VARIANT[order.status]} className="shrink-0">{REPAIR_STATUS_LABELS[order.status]}</Badge>
                      </div>
                      {order.reported_issue ? <p className="mt-0.5 break-words text-sm text-muted-foreground">{order.reported_issue}</p> : null}
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate">{order.customer_name}</span>
                      {order.customer_phone ? <span className="block text-xs text-muted-foreground">{order.customer_phone}</span> : null}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-medium">{order.is_warranty && !amount ? 'Garantía' : ars(amount)}</span>
                      {order.deposit_amount ? <span className="block text-xs text-muted-foreground">seña {ars(order.deposit_amount)}</span> : null}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1 font-medium text-foreground">
                      {orderNumber(order.order_number)}
                      {order.priority === 'URGENT' ? <Flame className="size-3.5 text-destructive" aria-label="Urgente" /> : null}
                    </span>
                    <span>Ingresó {formatDate(order.received_at)} · {daysSince(order.received_at)} d</span>
                    <span className={overdue ? 'text-destructive' : undefined}>
                      Promesa {order.promised_at ? formatDate(order.promised_at) : '—'}{overdue ? ' · Atrasada' : ''}
                    </span>
                    {order.approval_status === 'REJECTED' && OPEN_STATUSES.includes(order.status) ? <span className="text-destructive">{APPROVAL_LABELS.REJECTED}</span> : null}
                    {pickup ? <span className="text-warning">Sin retirar hace {daysSince(order.ready_at!)} d</span> : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto rounded-sm border border-border bg-card md:block">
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
              {visible.map((order) => {
                const overdue = isOverdue(order);
                const pickup = waitsPickup(order);
                const amount = order.final_amount ?? order.estimate_amount;
                return (
                  <TableRow key={order.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/repairs/${order.id}`)}>
                    <TableCell>
                      <span className="flex items-center gap-1 font-medium">
                        {orderNumber(order.order_number)}
                        {order.priority === 'URGENT' ? <Flame className="size-3.5 text-destructive" aria-label="Urgente" /> : null}
                      </span>
                      <span className="block text-xs text-muted-foreground">{formatDate(order.received_at)} · {daysSince(order.received_at)} d</span>
                    </TableCell>
                    <TableCell>
                      {order.customer_name}
                      <span className="block text-xs text-muted-foreground">{order.customer_phone ?? ''}</span>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <span className="flex items-center gap-2.5">
                        <DeviceThumb brand={order.device_brand} model={order.device_model} className="size-10" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1">
                            {deviceLabel(order)}
                            {order.is_warranty ? <ShieldCheck className="size-3.5 text-success" aria-label="Garantía" /> : null}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">{order.reported_issue}</span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={REPAIR_STATUS_VARIANT[order.status]}>{REPAIR_STATUS_LABELS[order.status]}</Badge>
                      {order.approval_status === 'REJECTED' && OPEN_STATUSES.includes(order.status) ? <span className="mt-0.5 block text-xs text-destructive">{APPROVAL_LABELS.REJECTED}</span> : null}
                      {pickup ? <span className="mt-0.5 block text-xs text-warning">Sin retirar hace {daysSince(order.ready_at!)} d</span> : null}
                    </TableCell>
                    <TableCell className={overdue ? 'text-destructive' : 'text-muted-foreground'}>
                      {order.promised_at ? formatDate(order.promised_at) : '—'}
                      {overdue ? <span className="block text-xs">Atrasada</span> : null}
                    </TableCell>
                    <TableCell className="text-right">
                      {order.is_warranty && !amount ? 'Garantía' : ars(amount)}
                      {order.deposit_amount ? <span className="block text-xs text-muted-foreground">seña {ars(order.deposit_amount)}</span> : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        </>
      )}
    </PageContainer>
  );
}
