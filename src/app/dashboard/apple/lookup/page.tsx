'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ExternalLink, LoaderCircle, ScanSearch, ShieldCheck, Wrench } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { ENACOM_IMEI_URL, useTacHint } from '@/components/apple/imei-check-panel';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  CONDITION_LABELS,
  DEVICE_STATUS_LABELS,
  DEVICE_STATUS_VARIANT,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUS_VARIANT,
  deviceName,
  formatDate,
  isValidImei,
  orderNumber,
  warrantyState,
} from '@/lib/apple';
import { devicesService, type DeviceLookup } from '@/services/apple/apple.service';

export default function DeviceLookupPage() {
  const [term, setTerm] = useState('');
  const [result, setResult] = useState<DeviceLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(event: FormEvent) {
    event.preventDefault();
    const value = term.trim();
    if (value.length < 3) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await devicesService.lookup(value));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  const empty = result && !result.devices.length && !result.repairs.length;
  const searchedImei = result ? term.replace(/\D/g, '') : '';
  const theftCheckImei = isValidImei(searchedImei) ? searchedImei : '';
  const tacHint = useTacHint(theftCheckImei);

  async function openEnacom() {
    try {
      await navigator.clipboard.writeText(theftCheckImei);
    } catch {
      // Clipboard can be blocked: the user can still type the IMEI.
    }
    window.open(ENACOM_IMEI_URL, '_blank', 'noopener,noreferrer');
  }

  return (
    <PageContainer className="space-y-6">
      <SectionTitle size="page" eyebrow="Apple / Garantías" title="Consulta por IMEI" description="Un cliente vuelve con un equipo: en segundos ves si se lo vendiste vos, cuándo, a quién, si tiene garantía y qué reparaciones tuvo." />

      <form onSubmit={search} className="flex max-w-2xl gap-2">
        <div className="relative flex-1">
          <ScanSearch className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus className="h-12 pl-10 font-mono text-base" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="IMEI completo o número de serie" />
        </div>
        <Button type="submit" variant="lime" className="h-12 px-6" disabled={loading || term.trim().length < 3}>
          {loading ? <LoaderCircle className="size-4 animate-spin" /> : null} Consultar
        </Button>
      </form>

      {error ? <Notice>{error}</Notice> : null}
      {theftCheckImei ? (
        <section className="flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-card p-4">
          <div className="text-sm">
            <p className="font-medium">¿Es robado? Verificalo gratis en ENACOM</p>
            <p className="text-xs text-muted-foreground">
              Sirve para iPhone y Android. Copiamos el IMEI: pegalo en la página oficial.
              {tacHint?.model ? ` Por sus primeros 8 dígitos, en tu negocio corresponde a ${tacHint.model}.` : ''}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={openEnacom}>
            <ExternalLink className="size-4" /> Consultar en ENACOM
          </Button>
        </section>
      ) : null}
      {empty ? <Notice tone="info">No encontramos equipos ni reparaciones con “{term}”. No fue vendido ni reparado por tu negocio.</Notice> : null}

      {result?.devices.map((device) => {
        const warranty = warrantyState(device);
        const client = device.sale?.client;
        const clientName = client ? client.business_name || [client.first_name, client.last_name].filter(Boolean).join(' ') : null;
        return (
          <section key={device.id} className="rounded-sm border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-medium">{deviceName(device)}</h2>
                  <Badge variant={DEVICE_STATUS_VARIANT[device.status]}>{DEVICE_STATUS_LABELS[device.status]}</Badge>
                </div>
                <p className="font-mono text-sm text-muted-foreground">{device.imei ?? device.serial_number}</p>
              </div>
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/dashboard/apple/devices/${device.id}`} />}>Ver ficha</Button>
            </div>
            {warranty ? (
              <div className={`mt-4 flex items-center gap-3 rounded-sm p-4 ${warranty.variant === 'success' ? 'bg-success-bg text-success' : 'bg-destructive-bg text-destructive'}`}>
                <ShieldCheck className="size-6" />
                <div>
                  <p className="font-semibold">{warranty.label}</p>
                  <p className="text-sm">Vendido el {formatDate(device.sold_at)} · garantía hasta {formatDate(device.warranty_until)}</p>
                </div>
              </div>
            ) : null}
            <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div><dt className="text-muted-foreground">Condición</dt><dd>{CONDITION_LABELS[device.condition]}{device.grade ? ` (${device.grade})` : ''}</dd></div>
              <div><dt className="text-muted-foreground">Batería</dt><dd>{device.battery_health !== null ? `${device.battery_health}%` : '—'}</dd></div>
              <div><dt className="text-muted-foreground">Ingresó</dt><dd>{formatDate(device.created_at)}</dd></div>
              {device.sale ? (
                <>
                  <div><dt className="text-muted-foreground">Cliente</dt><dd>{clientName || 'Consumidor final'}</dd></div>
                  <div><dt className="text-muted-foreground">Venta</dt><dd><Link className="text-primary hover:underline" href={`/dashboard/sales/${device.sale.id}`}>VTA-{String(device.sale.sale_number).padStart(8, '0')}</Link></dd></div>
                </>
              ) : null}
            </dl>
            {warranty?.variant === 'success' ? (
              <Button className="mt-4" variant="lime" size="sm" nativeButton={false} render={<Link href={`/dashboard/repairs/new?device=${device.id}&warranty=1`} />}>
                <Wrench className="size-4" /> Abrir orden por garantía
              </Button>
            ) : null}
          </section>
        );
      })}

      {result?.repairs.length ? (
        <section className="rounded-sm border border-border bg-card p-5">
          <h2 className="font-medium">Reparaciones con este IMEI</h2>
          <ul className="mt-3 divide-y divide-border">
            {result.repairs.map((repair) => (
              <li key={repair.id}>
                <Link href={`/dashboard/repairs/${repair.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-primary">
                  <span>
                    <strong>{orderNumber(repair.order_number)}</strong> · {repair.device_model} · {repair.reported_issue}
                    <span className="block text-xs text-muted-foreground">{repair.customer_name} · ingresó {formatDate(repair.received_at)}{repair.delivered_at ? ` · entregado ${formatDate(repair.delivered_at)}` : ''}</span>
                  </span>
                  <Badge variant={REPAIR_STATUS_VARIANT[repair.status]}>{REPAIR_STATUS_LABELS[repair.status]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageContainer>
  );
}
