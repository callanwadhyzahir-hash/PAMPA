'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ClipboardList, Wrench } from 'lucide-react';

import { Kpi } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { Button } from '@/components/ui/button';
import { REPAIR_STATUS_LABELS, ars } from '@/lib/apple';
import { appleService, type AppleSummary, type RepairStatus } from '@/services/apple/apple.service';

const BOARD: RepairStatus[] = ['RECEIVED', 'DIAGNOSING', 'WAITING_APPROVAL', 'WAITING_PARTS', 'IN_REPAIR', 'READY'];

/** Workflow colors: a tinted tile and a dot per repair stage. */
const BOARD_COLOR: Record<string, { tile: string; dot: string }> = {
  RECEIVED: { tile: 'bg-[#eef2ff] dark:bg-[#315efb]/15', dot: 'bg-[#315efb]' },
  DIAGNOSING: { tile: 'bg-[#f3ecff] dark:bg-[#7c3aed]/15', dot: 'bg-[#7c3aed]' },
  WAITING_APPROVAL: { tile: 'bg-[#fff4e2] dark:bg-[#d97706]/15', dot: 'bg-[#d97706]' },
  WAITING_PARTS: { tile: 'bg-[#ffebee] dark:bg-[#e11d48]/15', dot: 'bg-[#e11d48]' },
  IN_REPAIR: { tile: 'bg-[#e1f6f4] dark:bg-[#0f8f86]/15', dot: 'bg-[#0f8f86]' },
  READY: { tile: 'bg-[#e4f6ea] dark:bg-[#16a34a]/15', dot: 'bg-[#16a34a]' },
};

/** Home summary for repair shops (Android vertical): the workbench at a glance. */
export function RepairsOverview() {
  const [summary, setSummary] = useState<AppleSummary | null>(null);

  useEffect(() => {
    appleService.summary().then(setSummary).catch(() => setSummary(null));
  }, []);

  if (!summary) return null;
  const { repairs } = summary;

  return (
    <section className="space-y-4 rounded-sm border border-border bg-card p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <SectionTitle eyebrow="Tu taller" title="Servicio técnico" description="Equipos en el taller, atrasos y lo que facturó el servicio en los últimos 30 días." />
        <div className="flex flex-wrap gap-2">
          <Button variant="lime" nativeButton={false} render={<Link href="/dashboard/repairs/new" />}><Wrench className="size-4" /> Ingresar equipo</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/repairs" />}><ClipboardList className="size-4" /> Órdenes</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Equipos en el taller" value={String(repairs.open)} detail={repairs.byStatus.READY ? `${repairs.byStatus.READY} listos para retirar` : undefined} />
        <Kpi label="Atrasados" value={String(repairs.overdue)} tone={repairs.overdue ? 'warning' : undefined} detail="Pasaron la fecha prometida" />
        <Kpi label="Entregados (30 días)" value={String(repairs.delivered30d)} detail={repairs.revenue30d !== undefined ? `Cobrado ${ars(repairs.revenue30d)}` : undefined} />
        {repairs.profit30d !== undefined ? <Kpi label="Ganancia servicio (30 días)" value={ars(repairs.profit30d)} tone="success" detail="Descontando repuestos" /> : null}
      </div>

      <div className="rise-stagger grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {BOARD.map((status) => (
          <Link key={status} href="/dashboard/repairs" className={`rounded-2xl p-3 transition hover:-translate-y-0.5 hover:shadow-card ${BOARD_COLOR[status].tile}`}>
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><span className={`size-1.5 rounded-full ${BOARD_COLOR[status].dot}`} aria-hidden />{REPAIR_STATUS_LABELS[status]}</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">{repairs.byStatus[status] ?? 0}</p>
          </Link>
        ))}
      </div>

      {repairs.overdue ? (
        <Link href="/dashboard/repairs" className="flex items-center gap-2 rounded-sm border border-warning/40 bg-warning/5 px-3 py-2 text-sm hover:border-warning">
          <AlertTriangle className="size-4 text-warning" /> {repairs.overdue} reparaciones atrasadas: avisale al cliente o actualizá la fecha prometida.
        </Link>
      ) : null}
    </section>
  );
}
