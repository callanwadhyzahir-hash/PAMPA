'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoaderCircle, RotateCcw, Search, Settings2, ShieldCheck } from 'lucide-react';

import { Field, Notice, errorMessage } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { EmptyState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuthSession } from '@/hooks/use-auth-session';
import {
  CONDITION_LABELS,
  WARRANTY_STATE_LABELS,
  WARRANTY_STATE_VARIANT,
  formatDate,
  warrantyNumber,
} from '@/lib/apple';
import {
  warrantiesService,
  type DeviceCondition,
  type Warranty,
  type WarrantySettings,
} from '@/services/apple/apple.service';

const TABS = [
  { value: 'ACTIVE', label: 'Vigentes' },
  { value: 'EXPIRING', label: 'Vencen en 30 días' },
  { value: 'EXPIRED', label: 'Vencidas' },
  { value: 'VOID', label: 'Anuladas' },
  { value: '', label: 'Todas' },
];

const CONDITIONS: DeviceCondition[] = ['NEW_SEALED', 'NEW_OPEN', 'REFURBISHED', 'USED'];

function WarrantySettingsCard({ canEdit }: { canEdit: boolean }) {
  const [settings, setSettings] = useState<WarrantySettings | null>(null);
  const [defaults, setDefaults] = useState<WarrantySettings | null>(null);
  const [days, setDays] = useState<Record<string, string>>({});
  const [terms, setTerms] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const apply = useCallback((value: WarrantySettings & { defaults: WarrantySettings }) => {
    setSettings(value);
    setDefaults(value.defaults);
    setDays(Object.fromEntries(CONDITIONS.map((condition) => [condition, String(value.days[condition])])));
    setTerms(value.terms);
  }, []);

  useEffect(() => {
    warrantiesService.settings().then(apply).catch((reason) => setMessage({ tone: 'error', text: errorMessage(reason) }));
  }, [apply]);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      apply(
        await warrantiesService.updateSettings({
          days: Object.fromEntries(CONDITIONS.map((condition) => [condition, Number(days[condition]) || 0])) as Record<DeviceCondition, number>,
          terms,
        }),
      );
      setMessage({ tone: 'success', text: 'Listo. Las próximas ventas usan estos plazos y condiciones; las garantías ya emitidas no cambian.' });
    } catch (reason) {
      setMessage({ tone: 'error', text: errorMessage(reason) });
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return <LoadingState label="Cargando configuración" />;

  return (
    <section className="space-y-5 rounded-sm border border-border bg-card p-5">
      <div>
        <h2 className="flex items-center gap-2 font-medium"><Settings2 className="size-4" /> Plazos y condiciones</h2>
        <p className="text-sm text-muted-foreground">
          Al confirmar una venta, PAMPA emite el certificado con el plazo según la condición del equipo. Podés cambiarlo para un equipo puntual en su ficha o al vender. 0 = sin garantía.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CONDITIONS.map((condition) => (
          <Field key={condition} label={CONDITION_LABELS[condition]} hint={Number(days[condition]) ? `≈ ${(Number(days[condition]) / 30).toFixed(Number(days[condition]) % 30 ? 1 : 0)} meses` : 'Sin garantía'}>
            <div className="flex items-center gap-2">
              <Input type="number" min={0} max={3650} disabled={!canEdit} value={days[condition] ?? ''} onChange={(e) => setDays({ ...days, [condition]: e.target.value })} />
              <span className="text-sm text-muted-foreground">días</span>
            </div>
          </Field>
        ))}
      </div>
      <Field label="Condiciones impresas en el certificado" hint="Qué cubre, qué no cubre y cómo reclamar. Se copia en cada garantía al emitirla.">
        <Textarea rows={9} disabled={!canEdit} value={terms} onChange={(e) => setTerms(e.target.value)} className="text-sm" />
      </Field>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {canEdit ? (
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              if (!defaults) return;
              setDays(Object.fromEntries(CONDITIONS.map((condition) => [condition, String(defaults.days[condition])])));
              setTerms(defaults.terms);
            }}
          >
            <RotateCcw className="size-4" /> Restaurar sugeridos
          </Button>
          <Button variant="lime" disabled={saving || terms.trim().length < 20} onClick={() => void save()}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : null} Guardar
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function WarrantiesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const [status, setStatus] = useState(searchParams.get('status') ?? 'ACTIVE');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [warranties, setWarranties] = useState<Warranty[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(searchParams.get('settings') === '1');
  const canEdit = user?.permissions.includes('companies.update') ?? false;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await warrantiesService.list({ status, search: query });
      setWarranties(result.warranties);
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

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <SectionTitle
          size="page"
          eyebrow="Apple / Postventa"
          title="Garantías"
          description="Se generan solas al vender cada equipo, con el plazo que definas. Imprimilas, mandalas por WhatsApp o compartí el link."
        />
        <Button variant={showSettings ? 'secondary' : 'outline'} onClick={() => setShowSettings((value) => !value)}>
          <Settings2 className="size-4" /> Configurar plazos
        </Button>
      </div>

      {showSettings ? <WarrantySettingsCard canEdit={canEdit} /> : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${status === tab.value ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              {tab.label}
              {tab.value && counts[tab.value] ? <span className="ml-1.5 rounded-full bg-secondary px-1.5 text-xs">{counts[tab.value]}</span> : null}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cliente, IMEI, modelo o N.º de garantía" />
        </div>
      </div>

      {error ? <Notice>{error}</Notice> : null}

      {loading && !warranties.length ? (
        <LoadingState label="Cargando garantías" />
      ) : !warranties.length ? (
        <EmptyState
          icon={<ShieldCheck className="size-5" />}
          title="No hay garantías con este filtro"
          description="Cada vez que vendas un equipo desde “Vender equipo”, su garantía aparece acá automáticamente."
          action={<Button variant="lime" nativeButton={false} render={<Link href="/dashboard/apple/sell" />}>Vender equipo</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-sm border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Garantía</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Equipo</TableHead>
                <TableHead>Vence</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {warranties.map((warranty) => (
                <TableRow key={warranty.id} className="cursor-pointer" onClick={() => router.push(`/dashboard/sales/${warranty.sale_id}`)}>
                  <TableCell>
                    <span className="font-mono text-sm font-semibold">{warrantyNumber(warranty.warranty_number)}</span>
                    <span className="block text-xs text-muted-foreground">VTA-{String(warranty.sale.sale_number).padStart(8, '0')} · {formatDate(warranty.starts_at)}</span>
                  </TableCell>
                  <TableCell>
                    {warranty.customer_name}
                    <span className="block text-xs text-muted-foreground">{warranty.customer_phone ?? ''}</span>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <span className="block truncate">{warranty.device_description}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{warranty.imei ?? warranty.serial_number}</span>
                  </TableCell>
                  <TableCell>
                    {formatDate(warranty.ends_at)}
                    <span className="block text-xs text-muted-foreground">{warranty.days} días</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={warranty.state === 'ACTIVE' && warranty.days_left <= 30 ? 'warning' : WARRANTY_STATE_VARIANT[warranty.state]}>
                      {WARRANTY_STATE_LABELS[warranty.state]}
                      {warranty.state === 'ACTIVE' ? ` · ${warranty.days_left} d` : ''}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </PageContainer>
  );
}

export default function WarrantiesPageWrapper() {
  return (
    <Suspense fallback={<LoadingState label="Cargando" />}>
      <WarrantiesPage />
    </Suspense>
  );
}
