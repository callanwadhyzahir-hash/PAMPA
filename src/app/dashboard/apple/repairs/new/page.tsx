'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, LoaderCircle, UserRound } from 'lucide-react';

import { Field, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { LoadingState } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { APPLE_MODELS, INTAKE_CHECKLIST, isValidImei } from '@/lib/apple';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import { devicesService, repairsService } from '@/services/apple/apple.service';
import { clientsService, type Client } from '@/services/commercial/clients.service';

const COMMON_ISSUES = ['Cambio de pantalla', 'Cambio de batería', 'No carga / pin de carga', 'Cámara', 'Face ID', 'Tapa trasera', 'Mojado', 'No enciende', 'Parlante / micrófono', 'Software / restauración'];

function clientLabel(client: Client) {
  return client.business_name || [client.first_name, client.last_name].filter(Boolean).join(' ') || client.code;
}

function NewRepairPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [clientResults, setClientResults] = useState<Client[]>([]);
  const [client, setClient] = useState<Client | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    deviceModel: '',
    imei: '',
    deviceColor: '',
    accessories: '',
    reportedIssue: '',
    technicianName: '',
    estimateAmount: '',
    promisedAt: '',
    branchId: '',
    isWarranty: searchParams.get('warranty') === '1',
    warrantyDays: '90',
    devicePasscode: '',
  });
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    branchesService
      .list()
      .then((items) => {
        setBranches(items);
        setForm((current) => ({ ...current, branchId: current.branchId || items.find((b) => b.is_main)?.id || items[0]?.id || '' }));
      })
      .catch(() => setBranches([]));
  }, []);

  // Prefill from a device of our own stock or sold by us (?device=<id>).
  useEffect(() => {
    const id = searchParams.get('device');
    if (!id) return;
    devicesService
      .get(id)
      .then((device) => {
        setDeviceId(device.id);
        setForm((current) => ({
          ...current,
          deviceModel: [device.model, device.capacity].filter(Boolean).join(' '),
          imei: device.imei ?? '',
          deviceColor: device.color ?? '',
        }));
        const buyer = device.sale?.client;
        if (buyer) {
          setForm((current) => ({
            ...current,
            customerName: buyer.business_name || [buyer.first_name, buyer.last_name].filter(Boolean).join(' '),
            customerPhone: buyer.phone ?? '',
          }));
        }
      })
      .catch(() => undefined);
  }, [searchParams]);

  useEffect(() => {
    const term = clientSearch.trim();
    if (term.length < 2) {
      const timer = window.setTimeout(() => setClientResults([]), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      clientsService.list(term).then((items) => setClientResults(items.slice(0, 6))).catch(() => setClientResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [clientSearch]);

  const imeiDigits = form.imei.replace(/\D/g, '');
  const imeiError = imeiDigits && !isValidImei(imeiDigits) ? 'IMEI inválido: revisalo (marcá *#06#).' : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!client && !form.customerName.trim()) return setError('Indicá el nombre del cliente.');
    if (imeiError) return setError(imeiError);
    setSaving(true);
    setError(null);
    const checklistPayload: Record<string, boolean | string> = { ...checklist };
    if (form.devicePasscode.trim()) checklistPayload.codigo = form.devicePasscode.trim();
    try {
      const created = await repairsService.create({
        clientId: client?.id,
        customerName: client ? undefined : form.customerName.trim(),
        customerPhone: form.customerPhone.trim() || undefined,
        customerEmail: form.customerEmail.trim() || undefined,
        deviceId: deviceId ?? undefined,
        deviceModel: form.deviceModel.trim(),
        imei: imeiDigits || undefined,
        deviceColor: form.deviceColor.trim() || undefined,
        accessories: form.accessories.trim() || undefined,
        reportedIssue: form.reportedIssue.trim(),
        intakeChecklist: checklistPayload,
        technicianName: form.technicianName.trim() || undefined,
        estimateAmount: form.estimateAmount ? Number(form.estimateAmount) : undefined,
        promisedAt: form.promisedAt ? new Date(`${form.promisedAt}T19:00:00`).toISOString() : undefined,
        branchId: form.branchId || undefined,
        isWarranty: form.isWarranty,
        warrantyDays: form.warrantyDays ? Number(form.warrantyDays) : undefined,
      });
      router.push(`/dashboard/apple/repairs/${created.id}?created=1`);
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <div>
        <Link href="/dashboard/apple/repairs" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Servicio técnico
        </Link>
        <SectionTitle size="page" eyebrow="Apple / Servicio técnico" title="Nueva orden de servicio" description="Registrá cómo llega el equipo: te cubre ante reclamos y el cliente recibe su comprobante con seguimiento online." />
      </div>

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">Cliente</h2>
            {client ? (
              <div className="flex items-center justify-between rounded-sm bg-secondary/50 p-3">
                <span className="flex items-center gap-2 text-sm"><UserRound className="size-4" />{clientLabel(client)}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setClient(null)}>Cambiar</Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder="Buscar cliente existente…" />
                  {clientResults.length ? (
                    <ul className="absolute z-10 mt-1 w-full divide-y divide-border rounded-sm border border-border bg-card shadow-lg">
                      {clientResults.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="w-full px-3 py-2 text-left text-sm hover:bg-secondary/50"
                            onClick={() => {
                              setClient(item);
                              setForm((current) => ({ ...current, customerPhone: current.customerPhone || item.phone || '', customerEmail: current.customerEmail || item.email || '' }));
                              setClientSearch('');
                              setClientResults([]);
                            }}
                          >
                            {clientLabel(item)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <Field label="O nombre y apellido">
                  <Input value={form.customerName} onChange={(e) => set('customerName', e.target.value)} />
                </Field>
              </>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="WhatsApp" hint="Para avisarle cuando esté listo.">
                <Input type="tel" value={form.customerPhone} onChange={(e) => set('customerPhone', e.target.value)} placeholder="11 2345 6789" />
              </Field>
              <Field label="Email">
                <Input type="email" value={form.customerEmail} onChange={(e) => set('customerEmail', e.target.value)} />
              </Field>
            </div>
          </section>

          <section className="space-y-4 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">Equipo</h2>
            <datalist id="repair-models">{APPLE_MODELS.map((model) => <option key={model} value={model} />)}</datalist>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Modelo">
                <Input required list="repair-models" value={form.deviceModel} onChange={(e) => set('deviceModel', e.target.value)} />
              </Field>
              <Field label="IMEI" error={imeiError} hint="Opcional. Marcá *#06# para verlo.">
                <Input inputMode="numeric" className="font-mono" value={form.imei} onChange={(e) => set('imei', e.target.value)} />
              </Field>
              <Field label="Color">
                <Input value={form.deviceColor} onChange={(e) => set('deviceColor', e.target.value)} />
              </Field>
              <Field label="Código de desbloqueo" hint="Queda solo en la orden interna.">
                <Input value={form.devicePasscode} onChange={(e) => set('devicePasscode', e.target.value)} autoComplete="off" />
              </Field>
              <Field label="Accesorios que deja" className="sm:col-span-2">
                <Input value={form.accessories} onChange={(e) => set('accessories', e.target.value)} placeholder="Funda, cargador, chip…" />
              </Field>
            </div>
            <Field label="Falla que reporta el cliente">
              <Textarea required rows={3} value={form.reportedIssue} onChange={(e) => set('reportedIssue', e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_ISSUES.map((issue) => (
                <button key={issue} type="button" className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-foreground" onClick={() => set('reportedIssue', form.reportedIssue ? `${form.reportedIssue}, ${issue.toLowerCase()}` : issue)}>
                  {issue}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">Checklist de ingreso</h2>
            <p className="text-sm text-muted-foreground">Tildá lo que funciona al recibirlo. Lo que quede sin tildar figura como “no funciona / no verificado”.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {INTAKE_CHECKLIST.map((item) => (
                <label key={item.key} className={`flex items-center gap-2 rounded-sm border px-3 py-2 text-sm ${checklist[item.key] ? 'border-success/40 bg-success-bg' : 'border-border'}`}>
                  <input type="checkbox" checked={checklist[item.key] ?? false} onChange={(e) => setChecklist((current) => ({ ...current, [item.key]: e.target.checked }))} />
                  {item.label}
                </label>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="space-y-4 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">Trabajo</h2>
            <Field label="Sucursal">
              <select className={selectClass} value={form.branchId} onChange={(e) => set('branchId', e.target.value)}>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </Field>
            <Field label="Técnico">
              <Input value={form.technicianName} onChange={(e) => set('technicianName', e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isWarranty} onChange={(e) => set('isWarranty', e.target.checked)} />
              Es una garantía (sin cargo para el cliente)
            </label>
            {!form.isWarranty ? (
              <Field label="Presupuesto estimado (ARS)" hint="Podés dejarlo vacío y cargarlo después del diagnóstico.">
                <Input type="number" min={0} step="0.01" value={form.estimateAmount} onChange={(e) => set('estimateAmount', e.target.value)} />
              </Field>
            ) : null}
            <Field label="Fecha prometida">
              <Input type="date" value={form.promisedAt} onChange={(e) => set('promisedAt', e.target.value)} />
            </Field>
            <Field label="Garantía de la reparación (días)">
              <Input type="number" min={0} max={3650} value={form.warrantyDays} onChange={(e) => set('warrantyDays', e.target.value)} />
            </Field>
          </section>
          {error ? <Notice>{error}</Notice> : null}
          <Button type="submit" variant="lime" className="h-11 w-full" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : null} Crear orden
          </Button>
        </aside>
      </form>
    </PageContainer>
  );
}

export default function NewRepairPageWrapper() {
  return (
    <Suspense fallback={<LoadingState label="Cargando" />}>
      <NewRepairPage />
    </Suspense>
  );
}
