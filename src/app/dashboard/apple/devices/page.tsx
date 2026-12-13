'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BatteryMedium, BookText, FileSpreadsheet, Plus, Search, ShoppingCart, Smartphone } from 'lucide-react';

import { DeviceFormDialog } from '@/components/apple/device-form-dialog';
import { DeviceImage } from '@/components/apple/device-image';
import { DeviceImportDialog } from '@/components/apple/device-import-dialog';
import { IntakeRegisterDialog } from '@/components/apple/intake-register-dialog';
import { Kpi, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { useUsdRate, useWarehouses } from '@/components/apple/hooks';
import { PageContainer } from '@/components/layout/page-container';
import { SectionTitle } from '@/components/dashboard/section-title';
import { EmptyState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuthSession } from '@/hooks/use-auth-session';
import { canSeeCosts } from '@/lib/permissions';
import {
  CONDITION_LABELS,
  DEVICE_STATUS_LABELS,
  DEVICE_STATUS_VARIANT,
  ars,
  batteryTone,
  daysSince,
  toArs,
  usd,
} from '@/lib/apple';
import { devicesService, type Device } from '@/services/apple/apple.service';
import { APPLE_CATEGORIES, guessCategory, type AppleCategory } from '@/lib/apple-catalog';

const STATUS_TABS = [
  { value: 'ON_HAND', label: 'En el local' },
  { value: 'IN_STOCK', label: 'Disponibles' },
  { value: 'RESERVED', label: 'Reservados' },
  { value: 'IN_REPAIR', label: 'En servicio' },
  { value: 'SOLD', label: 'Vendidos' },
  { value: '', label: 'Todos' },
];

export default function DevicesPage() {
  const router = useRouter();
  const { user } = useAuthSession();
  const { rate } = useUsdRate();
  const warehouses = useWarehouses();
  const [devices, setDevices] = useState<Device[]>([]);
  const [status, setStatus] = useState('ON_HAND');
  const [condition, setCondition] = useState('');
  const [family, setFamily] = useState<AppleCategory | ''>('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const canManage = user?.permissions.includes('apple.devices.manage') ?? false;
  const showCosts = canSeeCosts(user);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDevices(await devicesService.list({ status, condition, search: query }));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [status, condition, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Family filter runs client-side: the model is free text, matched to the catalog.
  const shown = useMemo(
    () => (family ? devices.filter((device) => guessCategory(device.model) === family) : devices),
    [devices, family],
  );

  const totals = useMemo(() => {
    const available = shown.filter((device) => device.status === 'IN_STOCK' || device.status === 'RESERVED');
    const cost = available.reduce((sum, device) => sum + Number(device.cost_usd), 0);
    const value = available.reduce((sum, device) => sum + Number(device.price_usd), 0);
    return { count: available.length, cost, value, profit: value - cost };
  }, [shown]);

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <SectionTitle size="page" eyebrow="Apple / Stock" title="Equipos" description="Cada unidad con su IMEI, condición, batería y precio en dólares." />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/apple/sell" />}>
            <ShoppingCart className="size-4" /> Vender
          </Button>
          <Button variant="outline" onClick={() => setRegisterOpen(true)}>
            <BookText className="size-4" /> Libro de registro
          </Button>
          {canManage ? (
            <>
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <FileSpreadsheet className="size-4" /> Importar Excel
              </Button>
              <Button variant="lime" onClick={() => setFormOpen(true)}>
                <Plus className="size-4" /> Cargar equipo
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {!rate ? (
        <Notice tone="info">
          Todavía no cargaste la cotización del dólar: los precios en pesos no se pueden calcular.{' '}
          <Link className="font-medium text-primary hover:underline" href="/dashboard/apple/exchange-rate">Cargar cotización</Link>
        </Notice>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Disponibles (filtro)" value={String(totals.count)} detail="En stock y reservados" />
        {showCosts ? <Kpi label="Costo del stock" value={usd(totals.cost)} detail={rate ? ars(toArs(totals.cost, rate)) : undefined} /> : null}
        <Kpi label="Valor de venta" value={usd(totals.value)} detail={rate ? ars(toArs(totals.value, rate)) : undefined} />
        {showCosts ? <Kpi label="Ganancia potencial" value={usd(totals.profit)} tone="success" detail={totals.value ? `${((totals.profit / totals.value) * 100).toFixed(1)}% de margen` : undefined} /> : null}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${status === tab.value ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <select className={`${selectClass} w-40`} value={family} onChange={(e) => setFamily(e.target.value as AppleCategory | '')} aria-label="Tipo de equipo">
            <option value="">Todos los equipos</option>
            {APPLE_CATEGORIES.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
          <select className={`${selectClass} w-44`} value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Condición">
            <option value="">Toda condición</option>
            {Object.entries(CONDITION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar modelo, color, IMEI o serie" />
          </div>
        </div>
      </div>

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      {loading && !devices.length ? (
        <LoadingState label="Cargando equipos" />
      ) : !shown.length ? (
        <EmptyState
          icon={<Smartphone className="size-5" />}
          title="No hay equipos con este filtro"
          description={canManage ? 'Cargá tu primer equipo o importá tu planilla de Excel.' : 'Probá con otro filtro.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-sm border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Equipo</TableHead>
                <TableHead>IMEI / Serie</TableHead>
                <TableHead>Condición</TableHead>
                <TableHead className="text-right">Batería</TableHead>
                {showCosts ? <TableHead className="text-right">Costo</TableHead> : null}
                <TableHead className="text-right">Precio</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Días</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((device) => {
                const margin = Number(device.price_usd) - Number(device.cost_usd);
                return (
                  <TableRow key={device.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/apple/devices/${device.id}`)}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <DeviceImage device={device} size="sm" />
                        <div className="min-w-0">
                          <Link href={`/dashboard/apple/devices/${device.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                            {device.model}
                          </Link>
                          <span className="block text-xs text-muted-foreground">{[device.capacity, device.color].filter(Boolean).join(' · ') || '—'}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{device.imei ?? device.serial_number}</TableCell>
                    <TableCell>
                      <span className="text-sm">{CONDITION_LABELS[device.condition]}</span>
                      {device.grade ? <span className="ml-1 text-xs text-muted-foreground">({device.grade})</span> : null}
                      {device.origin === 'TRADE_IN' ? <Badge variant="neutral" className="ml-1.5">Canje</Badge> : null}
                    </TableCell>
                    <TableCell className={`text-right ${batteryTone(device.battery_health)}`}>
                      {device.battery_health !== null ? (
                        <span className="inline-flex items-center gap-1"><BatteryMedium className="size-3.5" />{device.battery_health}%</span>
                      ) : '—'}
                    </TableCell>
                    {showCosts ? <TableCell className="text-right text-sm text-muted-foreground">{usd(device.cost_usd)}</TableCell> : null}
                    <TableCell className="text-right">
                      <span className="font-medium">{Number(device.price_usd) ? usd(device.price_usd) : <span className="text-warning">Sin precio</span>}</span>
                      <span className="block text-xs text-muted-foreground">
                        {rate && Number(device.price_usd) ? ars(toArs(device.price_usd, rate)) : ''}
                        {showCosts && Number(device.price_usd) ? ` · +${margin.toFixed(0)}` : ''}
                      </span>
                    </TableCell>
                    <TableCell><Badge variant={DEVICE_STATUS_VARIANT[device.status]}>{DEVICE_STATUS_LABELS[device.status]}</Badge></TableCell>
                    <TableCell className={`text-right text-sm ${device.status !== 'SOLD' && daysSince(device.created_at) > 60 ? 'text-warning' : 'text-muted-foreground'}`}>
                      {device.status === 'SOLD' ? '—' : daysSince(device.created_at)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <DeviceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        warehouses={warehouses}
        rate={rate}
        onSaved={(device) => {
          setNotice(`Equipo cargado: ${device.model} ${device.imei ?? device.serial_number ?? ''}`);
          void load();
        }}
      />
      <DeviceImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        warehouses={warehouses}
        onImported={(created) => {
          setNotice(`Importamos ${created} equipos.`);
          void load();
        }}
      />
      <IntakeRegisterDialog open={registerOpen} onOpenChange={setRegisterOpen} />
    </PageContainer>
  );
}
