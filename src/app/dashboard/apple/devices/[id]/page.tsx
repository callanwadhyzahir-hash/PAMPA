'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, BatteryMedium, Pencil, Printer, ShieldCheck, ShoppingCart, Trash2, Wrench } from 'lucide-react';

import { DeviceFormDialog } from '@/components/apple/device-form-dialog';
import { Kpi, Notice, PrintSheet, errorMessage, selectClass } from '@/components/apple/fields';
import { useUsdRate, useWarehouses } from '@/components/apple/hooks';
import { PageContainer } from '@/components/layout/page-container';
import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthSession } from '@/hooks/use-auth-session';
import {
  CONDITION_LABELS,
  DEVICE_STATUS_LABELS,
  DEVICE_STATUS_VARIANT,
  ORIGIN_LABELS,
  REPAIR_STATUS_LABELS,
  ars,
  batteryTone,
  deviceName,
  formatDate,
  orderNumber,
  toArs,
  usd,
  warrantyState,
} from '@/lib/apple';
import { devicesService, type DeviceDetail } from '@/services/apple/apple.service';
import { companiesService } from '@/services/company/companies.service';

type ManualStatus = 'IN_STOCK' | 'RESERVED' | 'IN_REPAIR' | 'RETURNED';

export default function DeviceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthSession();
  const { rate } = useUsdRate();
  const warehouses = useWarehouses();
  const [device, setDevice] = useState<DeviceDetail | null>(null);
  const [company, setCompany] = useState<{ name: string; legal_name: string | null; tax_id: string; phone: string | null; email: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const canManage = user?.permissions.includes('apple.devices.manage') ?? false;

  const load = useCallback(async () => {
    setError(null);
    try {
      setDevice(await devicesService.get(params.id));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    companiesService.getCurrent().then(setCompany).catch(() => setCompany(null));
    return () => window.clearTimeout(timer);
  }, [load]);

  async function changeStatus(status: ManualStatus) {
    if (!device || status === device.status) return;
    const note = window.prompt('Nota (opcional)') ?? undefined;
    setSaving(true);
    setError(null);
    try {
      await devicesService.changeStatus(device.id, status, note || undefined);
      await load();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!device || !window.confirm('¿Eliminar este equipo? Usalo solo si lo cargaste por error.')) return;
    try {
      await devicesService.remove(device.id);
      router.push('/dashboard/apple/devices');
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  if (loading) return <LoadingState label="Cargando equipo" />;
  if (!device) return <ErrorState title="Equipo no disponible" description={error ?? 'No encontramos el equipo.'} />;

  const warranty = warrantyState(device);
  const profit = Number(device.price_usd) - Number(device.cost_usd);
  const soldProfit = device.sold_price_usd ? Number(device.sold_price_usd) - Number(device.cost_usd) : null;
  const clientName = device.sale?.client
    ? device.sale.client.business_name || [device.sale.client.first_name, device.sale.client.last_name].filter(Boolean).join(' ')
    : null;

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <Link href="/dashboard/apple/devices" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Equipos
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-heading font-medium tracking-tight">{device.model}</h1>
            <Badge variant={DEVICE_STATUS_VARIANT[device.status]}>{DEVICE_STATUS_LABELS[device.status]}</Badge>
            {warranty ? <Badge variant={warranty.variant}>{warranty.label}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {[device.capacity, device.color, CONDITION_LABELS[device.condition] + (device.grade ? ` ${device.grade}` : '')].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-1 font-mono text-sm">{device.imei ? `IMEI ${device.imei}` : `S/N ${device.serial_number}`}</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {device.status === 'IN_STOCK' || device.status === 'RESERVED' ? (
            <Button variant="lime" nativeButton={false} render={<Link href={`/dashboard/apple/sell?device=${device.id}`} />}>
              <ShoppingCart className="size-4" /> Vender
            </Button>
          ) : null}
          {device.status === 'SOLD' ? (
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> Certificado de garantía
            </Button>
          ) : null}
          {canManage ? (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Editar
            </Button>
          ) : null}
          <Button variant="outline" nativeButton={false} render={<Link href={`/dashboard/apple/repairs/new?device=${device.id}`} />}>
            <Wrench className="size-4" /> Servicio técnico
          </Button>
        </div>
      </div>

      {error ? <Notice>{error}</Notice> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Precio de venta" value={usd(device.price_usd)} detail={rate ? ars(toArs(device.price_usd, rate)) : 'Sin cotización cargada'} />
        <Kpi label="Mayorista" value={usd(device.wholesale_price_usd)} detail={rate && device.wholesale_price_usd ? ars(toArs(device.wholesale_price_usd, rate)) : undefined} />
        <Kpi label="Costo" value={usd(device.cost_usd)} detail={`Origen: ${ORIGIN_LABELS[device.origin]}`} />
        {soldProfit !== null ? (
          <Kpi label="Ganancia real" value={usd(soldProfit)} tone={soldProfit >= 0 ? 'success' : 'warning'} detail={`Vendido a ${usd(device.sold_price_usd)} (cotización ${device.sold_rate ?? '—'})`} />
        ) : (
          <Kpi label="Ganancia esperada" value={usd(profit)} tone="success" detail={Number(device.price_usd) ? `${((profit / Number(device.price_usd)) * 100).toFixed(1)}% de margen` : undefined} />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Ficha del equipo</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <dt className="text-muted-foreground">Batería</dt>
              <dd className={batteryTone(device.battery_health)}>
                {device.battery_health !== null ? <span className="inline-flex items-center gap-1"><BatteryMedium className="size-4" />{device.battery_health}%</span> : '—'}
              </dd>
              <dt className="text-muted-foreground">Depósito</dt>
              <dd>{device.warehouse?.name ?? '—'}</dd>
              <dt className="text-muted-foreground">Proveedor</dt>
              <dd>{device.supplier ?? '—'}</dd>
              <dt className="text-muted-foreground">Ingresó</dt>
              <dd>{formatDate(device.created_at)}</dd>
              <dt className="text-muted-foreground">Garantía que otorgás</dt>
              <dd>{device.warranty_days} días</dd>
              {device.sale ? (
                <>
                  <dt className="text-muted-foreground">Venta</dt>
                  <dd>
                    <Link className="text-primary hover:underline" href={`/dashboard/sales/${device.sale.id}`}>
                      VTA-{String(device.sale.sale_number).padStart(8, '0')}
                    </Link>{' '}
                    · {formatDate(device.sold_at)}
                  </dd>
                  <dt className="text-muted-foreground">Cliente</dt>
                  <dd>{clientName || 'Consumidor final'}</dd>
                  <dt className="text-muted-foreground">Garantía hasta</dt>
                  <dd>{formatDate(device.warranty_until)}</dd>
                </>
              ) : null}
              {device.trade_in_payment ? (
                <>
                  <dt className="text-muted-foreground">Recibido en canje</dt>
                  <dd>
                    <Link className="text-primary hover:underline" href={`/dashboard/sales/${device.trade_in_payment.sale_id}`}>Ver venta</Link>
                  </dd>
                </>
              ) : null}
            </dl>
            {device.notes ? <p className="mt-4 rounded-sm bg-secondary/50 p-3 text-sm">{device.notes}</p> : null}
            {canManage && device.status !== 'SOLD' ? (
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <span className="text-sm text-muted-foreground">Cambiar estado:</span>
                <select className={`${selectClass} w-56`} disabled={saving} value={device.status} onChange={(e) => void changeStatus(e.target.value as ManualStatus)}>
                  {(['IN_STOCK', 'RESERVED', 'IN_REPAIR', 'RETURNED'] as const).map((status) => (
                    <option key={status} value={status}>{DEVICE_STATUS_LABELS[status]}</option>
                  ))}
                </select>
                <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => void remove()}>
                  <Trash2 className="size-4" /> Eliminar
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Historial</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-3 border-l border-border pl-4">
                {device.device_event.map((event) => (
                  <li key={event.id} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary" />
                    <p>{event.description}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(event.created_at, true)}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          {device.repair_order.length ? (
            <Card>
              <CardHeader><CardTitle>Reparaciones</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {device.repair_order.map((order) => (
                  <Link key={order.id} href={`/dashboard/apple/repairs/${order.id}`} className="flex justify-between rounded-sm border border-border p-3 text-sm hover:bg-secondary/40">
                    <span>{orderNumber(order.order_number)} · {order.reported_issue}</span>
                    <span className="text-muted-foreground">{REPAIR_STATUS_LABELS[order.status]}</span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <DeviceFormDialog open={editing} onOpenChange={setEditing} device={device} warehouses={warehouses} rate={rate} onSaved={() => void load()} />

      {device.status === 'SOLD' ? (
        <PrintSheet>
          <div className="flex items-start justify-between border-b border-gray-300 pb-4">
            <div>
              <p className="text-lg font-semibold">{company?.legal_name || company?.name || 'Comercio'}</p>
              {company?.tax_id ? <p className="text-gray-600">CUIT {company.tax_id}</p> : null}
              {company?.phone ? <p className="text-gray-600">{company.phone}</p> : null}
            </div>
            <div className="text-right">
              <p className="flex items-center justify-end gap-1 text-base font-semibold"><ShieldCheck className="size-4" /> Certificado de garantía</p>
              <p className="text-gray-600">Fecha de venta: {formatDate(device.sold_at)}</p>
              {device.sale ? <p className="text-gray-600">Comprobante VTA-{String(device.sale.sale_number).padStart(8, '0')}</p> : null}
            </div>
          </div>
          <table className="mt-5 w-full text-left">
            <tbody>
              {[
                ['Cliente', clientName || 'Consumidor final'],
                ['Equipo', deviceName(device)],
                ['Condición', `${CONDITION_LABELS[device.condition]}${device.grade ? ` (grado ${device.grade})` : ''}`],
                [device.imei ? 'IMEI' : 'N.º de serie', device.imei ?? device.serial_number ?? '—'],
                ['Batería al momento de la venta', device.battery_health !== null ? `${device.battery_health}%` : '—'],
                ['Plazo de garantía', `${device.warranty_days} días`],
                ['Válida hasta', formatDate(device.warranty_until)],
              ].map(([label, value]) => (
                <tr key={label} className="border-b border-gray-200">
                  <th className="w-1/3 py-2 font-medium text-gray-600">{label}</th>
                  <td className="py-2">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-6 space-y-2 text-xs text-gray-700">
            <p className="font-semibold">Condiciones</p>
            <p>La garantía cubre fallas de funcionamiento no provocadas por el uso. No cubre golpes, humedad, pantallas o vidrios rotos, equipos abiertos o intervenidos por terceros, ni el desgaste normal de la batería.</p>
            <p>Para hacerla valer presentá este certificado y el equipo con el mismo IMEI / número de serie. El diagnóstico se realiza en nuestro servicio técnico.</p>
            <p>Esta garantía no afecta los derechos que te otorga la Ley 24.240 de Defensa del Consumidor.</p>
          </div>
          <div className="mt-14 grid grid-cols-2 gap-10 text-center text-xs text-gray-600">
            <p className="border-t border-gray-400 pt-2">Firma del vendedor</p>
            <p className="border-t border-gray-400 pt-2">Firma del cliente</p>
          </div>
        </PrintSheet>
      ) : null}
    </PageContainer>
  );
}
