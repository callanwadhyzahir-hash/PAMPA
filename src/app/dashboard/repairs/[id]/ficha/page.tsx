'use client';

import { PartRequestsCard } from '@/components/repairs/part-requests-card';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Flame, RefreshCw, UserCheck } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { PatternView } from '@/components/repairs/pattern-lock';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { DeviceThumb } from '@/components/repairs/device-thumb';
import { REPAIR_STATUS_LABELS, REPAIR_STATUS_VARIANT, formatDate, orderNumber } from '@/lib/apple';
import {
  APPROVAL_LABELS,
  BENCH_LEVELS,
  CHECK_RESULT_LABELS,
  LOCK_LABELS,
  PHYSICAL_CONDITIONS,
  benchVerdict,
  daysBetween,
  deviceLabel,
  orderChecks,
} from '@/lib/repairs';
import { cn } from '@/lib/utils';
import { repairsService, type RepairOrderDetail, type RepairStatus } from '@/services/apple/apple.service';

/** Live status refresh while the card stays open on the technician's phone. */
const REFRESH_MS = 30_000;

/** Next steps a technician can take from the bench, by current status. */
const BENCH_ACTIONS: Partial<Record<RepairStatus, Array<{ status: RepairStatus; label: string }>>> = {
  RECEIVED: [{ status: 'DIAGNOSING', label: 'Empezar diagnóstico' }],
  DIAGNOSING: [
    { status: 'IN_REPAIR', label: 'Empezar reparación' },
    { status: 'WAITING_PARTS', label: 'Falta repuesto' },
  ],
  WAITING_PARTS: [{ status: 'IN_REPAIR', label: 'Llegó el repuesto: reparar' }],
  IN_REPAIR: [
    { status: 'READY', label: 'Terminado: listo para retirar' },
    { status: 'WAITING_PARTS', label: 'Falta repuesto' },
  ],
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-sm border border-border bg-card p-4">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

export default function RepairBenchPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuthSession();
  const [order, setOrder] = useState<RepairOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showLock, setShowLock] = useState(false);
  const [note, setNote] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const canManage = user?.permissions.includes('apple.repairs.manage') ?? false;

  const load = useCallback(async () => {
    try {
      setOrder(await repairsService.get(params.id));
      setUpdatedAt(new Date());
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  async function run(action: () => Promise<RepairOrderDetail>, success: string) {
    setSaving(true);
    setError(null);
    try {
      setOrder(await action());
      setUpdatedAt(new Date());
      setNotice(success);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  function changeStatus(status: RepairStatus) {
    if (!order) return;
    void run(() => repairsService.changeStatus(order.id, status), `Estado: ${REPAIR_STATUS_LABELS[status]}.`);
  }

  function takeOrder() {
    if (!order || !user) return;
    const name = `${user.firstName} ${user.lastName}`.trim();
    void run(() => repairsService.update(order.id, { technicianName: name }), `Te asignaste la orden, ${user.firstName}.`);
  }

  function addNote(event: FormEvent) {
    event.preventDefault();
    if (!order || !note.trim()) return;
    void run(async () => {
      const result = await repairsService.addNote(order.id, note.trim(), false);
      setNote('');
      return result;
    }, 'Nota interna guardada.');
  }

  if (loading) return <LoadingState label="Cargando ficha" />;
  if (!order) return <ErrorState description={error ?? 'No encontramos la orden.'} />;

  const verdict = benchVerdict(order);
  const level = BENCH_LEVELS[verdict.level];
  const checklist = order.intake_checklist ?? {};
  const checks = orderChecks(user?.company.businessVertical, checklist);
  const failed = checks.filter((item) => item.result === 'FAIL');
  const untested = checks.filter((item) => item.result === 'NA');
  const physical = PHYSICAL_CONDITIONS.filter((item) => checklist[`fis_${item.key}`] === true);
  const observations = typeof checklist.observaciones === 'string' ? checklist.observaciones : null;
  const legacyCode = typeof checklist.codigo === 'string' ? checklist.codigo : null;
  const lockCode = order.lock_type === 'NONE' ? legacyCode : order.lock_code;
  const waited = daysBetween(order.received_at);
  const notes = order.repair_order_event.filter((event) => event.note).slice(-5).reverse();
  const actions = canManage ? (BENCH_ACTIONS[order.status] ?? []) : [];
  const blockedByApproval = order.approval_status === 'PENDING' || order.approval_status === 'REJECTED';

  return (
    <div className="mx-auto max-w-lg space-y-3 p-3 pb-10">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/dashboard/repairs/${order.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Orden completa
        </Link>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <RefreshCw className="size-3" /> {updatedAt ? updatedAt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : ''}
        </button>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold">{orderNumber(order.order_number)}</h1>
          <Badge variant={REPAIR_STATUS_VARIANT[order.status]}>{REPAIR_STATUS_LABELS[order.status]}</Badge>
          {order.priority === 'URGENT' ? <Badge variant="danger"><Flame className="size-3" /> Urgente</Badge> : null}
          {order.is_warranty ? <Badge variant="success">Garantía</Badge> : null}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <DeviceThumb brand={order.device_brand} model={order.device_model} color={order.device_color} className="size-20 border border-border" />
          <p className="text-base font-medium">{deviceLabel(order)}{order.device_color ? ` · ${order.device_color}` : ''}</p>
        </div>
        <p className="text-sm text-muted-foreground">
          {order.customer_name}{order.imei ? <span className="ml-1 font-mono">· IMEI {order.imei}</span> : null}
        </p>
      </div>

      {/* Verdict: the one thing the technician needs at a glance */}
      <section className={cn('rounded-sm border p-4', level.tone)}>
        <p className="text-2xl font-bold">{level.title}</p>
        <ul className="mt-1 space-y-0.5 text-sm">
          {verdict.reasons.map((reason) => <li key={reason}>• {reason}</li>)}
        </ul>
      </section>

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-sm border border-border bg-card p-2">
          <p className="text-lg font-semibold">{waited}</p>
          <p className="text-[11px] text-muted-foreground">{waited === 1 ? 'día' : 'días'} en taller</p>
        </div>
        <div className="rounded-sm border border-border bg-card p-2">
          <p className="text-sm font-semibold">{order.promised_at ? formatDate(order.promised_at) : '—'}</p>
          <p className="text-[11px] text-muted-foreground">Entrega</p>
        </div>
        <div className="rounded-sm border border-border bg-card p-2">
          <p className="truncate text-sm font-semibold">{order.technician_name ?? 'Nadie'}</p>
          <p className="text-[11px] text-muted-foreground">Técnico</p>
        </div>
      </div>

      {actions.length || (canManage && !order.technician_name) ? (
        <div className="grid gap-2">
          {actions.map((action) => (
            <Button
              key={action.status}
              size="lg"
              variant={action.status === 'WAITING_PARTS' ? 'outline' : 'default'}
              disabled={saving || (action.status === 'IN_REPAIR' && blockedByApproval)}
              onClick={() => changeStatus(action.status)}
            >
              {action.label}
            </Button>
          ))}
          {canManage && !order.technician_name ? (
            <Button size="lg" variant="outline" disabled={saving} onClick={takeOrder}>
              <UserCheck className="size-4" /> Me la quedo
            </Button>
          ) : null}
          {order.status === 'DIAGNOSING' && blockedByApproval ? (
            <p className="text-xs text-muted-foreground">Para reparar hace falta que el cliente apruebe el presupuesto.</p>
          ) : null}
        </div>
      ) : null}

      <Section title="Falla que reporta el cliente">
        <p className="text-sm">{order.reported_issue}</p>
      </Section>

      {order.diagnosis ? (
        <Section title="Diagnóstico">
          <p className="text-sm">{order.diagnosis}</p>
          {order.approval_status ? <p className="mt-1 text-xs text-muted-foreground">{APPROVAL_LABELS[order.approval_status]}</p> : null}
        </Section>
      ) : null}

      <Section title="Desbloqueo">
        {order.lock_type === 'NONE' && !legacyCode ? (
          <p className="text-sm">Sin bloqueo</p>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm">
                {LOCK_LABELS[order.lock_type === 'NONE' ? 'PIN' : order.lock_type]}
                {order.lock_type !== 'PATTERN' ? (
                  <span className="ml-2 font-mono text-lg">{showLock ? lockCode : '••••••'}</span>
                ) : null}
              </p>
              <Button variant="ghost" size="sm" onClick={() => setShowLock((value) => !value)}>
                {showLock ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {showLock ? 'Ocultar' : 'Ver'}
              </Button>
            </div>
            {order.lock_type === 'PATTERN' && showLock ? <PatternView value={order.lock_code} className="size-32" /> : null}
          </div>
        )}
      </Section>

      <Section title="Cómo entró el equipo">
        {failed.length ? (
          <div className="mb-2">
            <p className="text-xs font-medium text-destructive">No funciona</p>
            <p className="text-sm">{failed.map((item) => item.label).join(', ')}</p>
          </div>
        ) : (
          <p className="mb-2 text-sm text-muted-foreground">No se marcaron fallas en la prueba de ingreso.</p>
        )}
        {untested.length ? (
          <p className="mb-2 text-xs text-muted-foreground">{CHECK_RESULT_LABELS.NA}: {untested.map((item) => item.label).join(', ')}</p>
        ) : null}
        {physical.length ? (
          <p className="text-sm"><span className="font-medium">Daños: </span>{physical.map((item) => item.label).join(', ')}</p>
        ) : null}
        {observations ? <p className="mt-1 text-sm"><span className="font-medium">Obs.: </span>{observations}</p> : null}
        <p className="mt-1 text-sm"><span className="font-medium">Accesorios: </span>{order.accessories ?? 'Ninguno'}</p>
      </Section>

      {order.repair_order_part.length ? (
        <Section title="Repuestos asignados">
          <ul className="space-y-1 text-sm">
            {order.repair_order_part.map((part) => (
              <li key={part.id}>{Number(part.quantity)} × {part.product_name}</li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Repuestos que faltan">
        <PartRequestsCard
          key={order.repair_part_request.map((request) => `${request.id}:${request.status}`).join(',')}
          repairId={order.id}
          requests={order.repair_part_request}
          canManage={canManage}
          closed={order.status === 'DELIVERED' || order.status === 'CANCELLED'}
          onChange={(requests) => setOrder((current) => (current ? { ...current, repair_part_request: requests } : current))}
        />
      </Section>

      <Section title="Notas">
        {notes.length ? (
          <ul className="mb-3 space-y-2">
            {notes.map((event) => (
              <li key={event.id} className="text-sm">
                <p>{event.note}</p>
                <p className="text-[11px] text-muted-foreground">
                  {formatDate(event.created_at, true)}{event.visible_to_customer ? ' · visible al cliente' : ' · interna'}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-sm text-muted-foreground">Sin notas todavía.</p>
        )}
        {canManage ? (
          <form onSubmit={addNote} className="flex gap-2">
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Nota interna para el taller" aria-label="Nota interna" />
            <Button type="submit" variant="outline" disabled={saving || !note.trim()}>Guardar</Button>
          </form>
        ) : null}
      </Section>
    </div>
  );
}
