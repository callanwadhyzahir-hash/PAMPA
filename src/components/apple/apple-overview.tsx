'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, DollarSign, Plus, ScanSearch, ShoppingCart, Wrench } from 'lucide-react';

import { Kpi } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { Button } from '@/components/ui/button';
import { CONDITION_LABELS, REPAIR_STATUS_LABELS, ars, formatDate, toArs, usd } from '@/lib/apple';
import { appleService, type AppleSummary, type DeviceCondition, type RepairStatus } from '@/services/apple/apple.service';

export function AppleOverview({ offersRepairs }: { offersRepairs: boolean }) {
  const [summary, setSummary] = useState<AppleSummary | null>(null);

  useEffect(() => {
    appleService.summary().then(setSummary).catch(() => setSummary(null));
  }, []);

  if (!summary) return null;
  const rate = summary.rate ? Number(summary.rate.rate) : null;
  const { devices, sales30d, repairs } = summary;
  const alerts = [
    !summary.rate ? { text: 'Cargá la cotización del dólar para poder vender.', href: '/dashboard/apple/exchange-rate' } : null,
    devices.withoutPrice ? { text: `${devices.withoutPrice} equipos sin precio de venta.`, href: '/dashboard/apple/devices' } : null,
    devices.aged ? { text: `${devices.aged} equipos llevan más de 60 días en stock.`, href: '/dashboard/apple/devices' } : null,
    devices.lowBattery ? { text: `${devices.lowBattery} equipos con batería por debajo del 80%.`, href: '/dashboard/apple/devices' } : null,
    summary.warranties?.expiring30d
      ? { text: `${summary.warranties.expiring30d === 1 ? '1 garantía vence' : `${summary.warranties.expiring30d} garantías vencen`} en los próximos 30 días: buen momento para ofrecer un cambio de equipo.`, href: '/dashboard/apple/warranties?status=EXPIRING' }
      : null,
    offersRepairs && repairs.overdue ? { text: `${repairs.overdue} reparaciones atrasadas respecto de la fecha prometida.`, href: '/dashboard/repairs' } : null,
  ].filter((alert): alert is { text: string; href: string } => alert !== null);

  return (
    <section className="space-y-4 rounded-sm border border-border bg-card p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <SectionTitle
          eyebrow="Tu negocio Apple"
          title="Equipos y servicio técnico"
          description={summary.rate ? `Dólar ${ars(summary.rate.rate)} · actualizado ${formatDate(summary.rate.created_at, true)}` : 'Sin cotización del dólar cargada'}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="lime" nativeButton={false} render={<Link href="/dashboard/apple/sell" />}><ShoppingCart className="size-4" /> Vender equipo</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/apple/devices" />}><Plus className="size-4" /> Cargar equipo</Button>
          {offersRepairs ? <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/repairs/new" />}><Wrench className="size-4" /> Nueva orden</Button> : null}
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/apple/lookup" />}><ScanSearch className="size-4" /> IMEI</Button>
          <Button variant="ghost" nativeButton={false} render={<Link href="/dashboard/apple/exchange-rate" />}><DollarSign className="size-4" /> Dólar</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Equipos en stock" value={String(devices.inStock)} detail={`${devices.onHand} en el local · ${devices.inRepair} en servicio`} />
        <Kpi label="Valor del stock" value={usd(devices.stockValueUsd)} detail={[devices.stockCostUsd !== undefined ? `Costo ${usd(devices.stockCostUsd)}` : null, rate ? ars(toArs(devices.stockValueUsd, rate)) : null].filter(Boolean).join(' · ') || undefined} />
        <Kpi label="Vendidos (30 días)" value={String(sales30d.units)} detail={sales30d.revenueUsd !== undefined ? `Facturado ${usd(sales30d.revenueUsd)}` : undefined} />
        {sales30d.profitUsd !== undefined ? <Kpi label="Ganancia equipos (30 días)" value={usd(sales30d.profitUsd)} tone="success" detail={rate ? ars(toArs(sales30d.profitUsd, rate)) : undefined} /> : null}
        {offersRepairs ? (
          <>
            <Kpi label="Reparaciones abiertas" value={String(repairs.open)} detail={repairs.byStatus.READY ? `${repairs.byStatus.READY} listas para retirar` : undefined} />
            <Kpi label="Atrasadas" value={String(repairs.overdue)} tone={repairs.overdue ? 'warning' : undefined} />
            <Kpi label="Entregadas (30 días)" value={String(repairs.delivered30d)} detail={repairs.revenue30d !== undefined ? `Cobrado ${ars(repairs.revenue30d)}` : undefined} />
            {repairs.profit30d !== undefined ? <Kpi label="Ganancia servicio (30 días)" value={ars(repairs.profit30d)} tone="success" detail="Descontando repuestos" /> : null}
          </>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-sm border border-border p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Más vendidos (30 días)</p>
          {sales30d.topModels.length ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {sales30d.topModels.map((item) => (
                <li key={item.model} className="flex justify-between"><span>{item.model}</span><span className="text-muted-foreground">{item.units}</span></li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted-foreground">Todavía sin ventas de equipos.</p>}
        </div>
        <div className="rounded-sm border border-border p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Stock por condición</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {Object.entries(devices.byCondition).map(([condition, count]) => (
              <li key={condition} className="flex justify-between"><span>{CONDITION_LABELS[condition as DeviceCondition] ?? condition}</span><span className="text-muted-foreground">{count}</span></li>
            ))}
            {!Object.keys(devices.byCondition).length ? <li className="text-muted-foreground">Sin equipos cargados.</li> : null}
          </ul>
          {offersRepairs && Object.keys(repairs.byStatus).length ? (
            <>
              <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">Taller</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {Object.entries(repairs.byStatus).map(([status, count]) => (
                  <li key={status} className="flex justify-between"><span>{REPAIR_STATUS_LABELS[status as RepairStatus] ?? status}</span><span className="text-muted-foreground">{count}</span></li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
        <div className="rounded-sm border border-border p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Para revisar</p>
          {alerts.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {alerts.map((alert) => (
                <li key={alert.text}>
                  <Link href={alert.href} className="flex gap-2 hover:text-primary"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{alert.text}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted-foreground">Todo en orden 👌</p>}
        </div>
      </div>
    </section>
  );
}
