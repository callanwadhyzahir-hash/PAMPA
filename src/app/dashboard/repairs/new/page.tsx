'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Ban, Check, LoaderCircle, UserRound, X } from 'lucide-react';

import { Field, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { LoadingState } from '@/components/pampa-ui';
import { PatternInput } from '@/components/repairs/pattern-lock';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuthSession } from '@/hooks/use-auth-session';
import { isValidImei } from '@/lib/apple';
import {
  ACCESSORY_PICKS,
  ANDROID_BRAND_NAMES,
  COMMON_ISSUES,
  LOCK_LABELS,
  PHYSICAL_CONDITIONS,
  checksFor,
  modelSuggestions,
  type CheckResult,
} from '@/lib/repairs';
import { cn } from '@/lib/utils';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import { devicesService, repairsService, type LockType, type RepairPriority } from '@/services/apple/apple.service';
import { clientsService, type Client } from '@/services/commercial/clients.service';

function clientLabel(client: Client) {
  return client.business_name || [client.first_name, client.last_name].filter(Boolean).join(' ') || client.code;
}

const RESULT_STYLE: Record<CheckResult, string> = {
  OK: 'border-success/50 bg-success-bg text-success',
  FAIL: 'border-destructive/50 bg-destructive/10 text-destructive',
  NA: 'border-border bg-secondary text-muted-foreground',
};

function NewRepairPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const vertical = user?.company.businessVertical;
  const isApple = vertical === 'APPLE';
  const checks = checksFor(vertical);
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [clientResults, setClientResults] = useState<Client[]>([]);
  const [client, setClient] = useState<Client | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    deviceBrand: '',
    deviceModel: '',
    imei: '',
    deviceColor: '',
    accessories: '',
    reportedIssue: '',
    technicianName: '',
    estimateAmount: '',
    depositAmount: '',
    promisedAt: '',
    branchId: '',
    isWarranty: searchParams.get('warranty') === '1',
    warrantyDays: '90',
    priority: 'NORMAL' as RepairPriority,
    lockType: 'NONE' as LockType,
    lockCode: '',
    observations: '',
  });
  const [powersOn, setPowersOn] = useState<boolean | null>(null);
  const [accountLinked, setAccountLinked] = useState(false);
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [physical, setPhysical] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    if (!isApple) return;
    const timer = window.setTimeout(() => setForm((current) => ({ ...current, deviceBrand: current.deviceBrand || 'Apple' })), 0);
    return () => window.clearTimeout(timer);
  }, [isApple]);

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
  const models = modelSuggestions(vertical, form.deviceBrand);
  const accessoryList = form.accessories.split(',').map((item) => item.trim()).filter(Boolean);

  function markAll(result: CheckResult) {
    setResults(Object.fromEntries(checks.map((item) => [item.key, result])));
  }

  function choosePowersOn(value: boolean) {
    setPowersOn(value);
    // A dead phone cannot be tested: everything goes as "sin probar".
    if (!value) markAll('NA');
  }

  function toggleAccessory(item: string) {
    const next = accessoryList.includes(item) ? accessoryList.filter((value) => value !== item) : [...accessoryList, item];
    set('accessories', next.join(', '));
  }

  function addIssue(issue: string) {
    set('reportedIssue', form.reportedIssue ? `${form.reportedIssue}, ${issue.toLowerCase()}` : issue);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!client && !form.customerName.trim()) return setError('Indicá el nombre del cliente.');
    if (imeiError) return setError(imeiError);
    if (powersOn === null) return setError('Indicá si el equipo enciende al recibirlo.');
    if (form.lockType !== 'NONE' && !form.lockCode.trim()) {
      return setError(form.lockType === 'PATTERN' ? 'Dibujá el patrón de desbloqueo.' : 'Ingresá el código de desbloqueo.');
    }
    if (form.lockType === 'PATTERN' && form.lockCode.split('-').length < 4) return setError('El patrón debe unir al menos 4 puntos.');
    setSaving(true);
    setError(null);
    const checklist: Record<string, boolean | string> = {
      ...results,
      enciende: powersOn ? 'OK' : 'FAIL',
      cuentaVinculada: accountLinked,
    };
    for (const [key, value] of Object.entries(physical)) if (value) checklist[`fis_${key}`] = true;
    if (form.observations.trim()) checklist.observaciones = form.observations.trim();
    try {
      const created = await repairsService.create({
        clientId: client?.id,
        customerName: client ? undefined : form.customerName.trim(),
        customerPhone: form.customerPhone.trim() || undefined,
        customerEmail: form.customerEmail.trim() || undefined,
        deviceId: deviceId ?? undefined,
        deviceBrand: form.deviceBrand.trim() || undefined,
        deviceModel: form.deviceModel.trim(),
        imei: imeiDigits || undefined,
        deviceColor: form.deviceColor.trim() || undefined,
        accessories: form.accessories.trim() || undefined,
        reportedIssue: form.reportedIssue.trim(),
        intakeChecklist: checklist,
        lockType: form.lockType,
        lockCode: form.lockType === 'NONE' ? undefined : form.lockCode.trim(),
        priority: form.priority,
        technicianName: form.technicianName.trim() || undefined,
        estimateAmount: form.estimateAmount ? Number(form.estimateAmount) : undefined,
        promisedAt: form.promisedAt ? new Date(`${form.promisedAt}T19:00:00`).toISOString() : undefined,
        branchId: form.branchId || undefined,
        isWarranty: form.isWarranty,
        warrantyDays: form.warrantyDays ? Number(form.warrantyDays) : undefined,
      });
      const deposit = Number(form.depositAmount);
      router.push(`/dashboard/repairs/${created.id}?created=1${deposit > 0 && !form.isWarranty ? `&deposit=${deposit}` : ''}`);
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <div>
        <Link href="/dashboard/repairs" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Servicio técnico
        </Link>
        <SectionTitle
          size="page"
          eyebrow="Servicio técnico"
          title="Ingreso de equipo"
          description="Revisá el equipo con el cliente presente: el checklist y el estado físico quedan en el comprobante firmado y te cubren ante reclamos."
        />
      </div>

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">1. Cliente</h2>
            {client ? (
              <div className="flex items-center justify-between rounded-sm bg-secondary/50 p-3">
                <span className="flex items-center gap-2 text-sm"><UserRound className="size-4" />{clientLabel(client)}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setClient(null)}>Cambiar</Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder="Buscar cliente existente (nombre, DNI, teléfono)…" />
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
              <Field label="WhatsApp" hint="Le avisamos cada cambio de estado.">
                <Input type="tel" value={form.customerPhone} onChange={(e) => set('customerPhone', e.target.value)} placeholder="11 2345 6789" />
              </Field>
              <Field label="Email">
                <Input type="email" value={form.customerEmail} onChange={(e) => set('customerEmail', e.target.value)} />
              </Field>
            </div>
          </section>

          <section className="space-y-4 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">2. Equipo</h2>
            <datalist id="repair-brands">
              {[...(isApple ? ['Apple'] : []), ...ANDROID_BRAND_NAMES, ...(isApple ? [] : ['Apple'])].map((brand) => <option key={brand} value={brand} />)}
            </datalist>
            <datalist id="repair-models">{models.map((model) => <option key={model} value={model} />)}</datalist>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Marca">
                <Input list="repair-brands" value={form.deviceBrand} onChange={(e) => set('deviceBrand', e.target.value)} placeholder="Samsung, Motorola, Xiaomi…" />
              </Field>
              <Field label="Modelo" hint={models.length ? `${models.length} modelos sugeridos` : undefined}>
                <Input required list="repair-models" value={form.deviceModel} onChange={(e) => set('deviceModel', e.target.value)} placeholder={isApple ? 'iPhone 13' : 'Galaxy A54'} />
              </Field>
              <Field label="IMEI" error={imeiError} hint="Marcá *#06# o mirá la bandeja del chip.">
                <Input inputMode="numeric" className="font-mono" value={form.imei} onChange={(e) => set('imei', e.target.value)} />
              </Field>
              <Field label="Color">
                <Input value={form.deviceColor} onChange={(e) => set('deviceColor', e.target.value)} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">¿Enciende?</span>
                <div className="flex gap-2">
                  {[
                    { value: true, label: 'Sí, enciende' },
                    { value: false, label: 'No enciende' },
                  ].map((option) => (
                    <button
                      key={String(option.value)}
                      type="button"
                      onClick={() => choosePowersOn(option.value)}
                      className={cn('flex-1 rounded-sm border px-3 py-2 text-sm', powersOn === option.value ? (option.value ? RESULT_STYLE.OK : RESULT_STYLE.FAIL) : 'border-border text-muted-foreground hover:text-foreground')}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-start gap-2 self-end rounded-sm border border-border px-3 py-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={accountLinked} onChange={(e) => setAccountLinked(e.target.checked)} />
                <span>
                  {isApple ? 'Tiene iCloud activo' : 'Tiene cuenta Google activa'}
                  <span className="block text-xs text-muted-foreground">Si hay que formatear, el cliente necesita su contraseña (FRP).</span>
                </span>
              </label>
            </div>

            <div className="space-y-3 rounded-sm border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Desbloqueo del equipo</span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(LOCK_LABELS) as LockType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, lockType: type, lockCode: '' }))}
                      className={cn('rounded-full border px-3 py-1 text-xs', form.lockType === type ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}
                    >
                      {LOCK_LABELS[type]}
                    </button>
                  ))}
                </div>
              </div>
              {form.lockType === 'PATTERN' ? (
                <PatternInput value={form.lockCode} onChange={(value) => set('lockCode', value)} />
              ) : form.lockType !== 'NONE' ? (
                <Input
                  value={form.lockCode}
                  onChange={(e) => set('lockCode', e.target.value)}
                  inputMode={form.lockType === 'PIN' ? 'numeric' : 'text'}
                  className="max-w-xs font-mono"
                  autoComplete="off"
                  placeholder={form.lockType === 'PIN' ? '1234' : 'Contraseña'}
                />
              ) : null}
              <p className="text-xs text-muted-foreground">Queda solo en la orden interna y en la etiqueta del equipo: nunca en el comprobante ni en el seguimiento del cliente.</p>
            </div>

            <div className="space-y-1.5">
              <Field label="Accesorios que deja">
                <Input value={form.accessories} onChange={(e) => set('accessories', e.target.value)} placeholder="Ninguno" />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {ACCESSORY_PICKS.map((item) => (
                  <button key={item} type="button" onClick={() => toggleAccessory(item)} className={cn('rounded-full border px-2.5 py-1 text-xs', accessoryList.includes(item) ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}>
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <Field label="Falla que reporta el cliente">
              <Textarea required rows={3} value={form.reportedIssue} onChange={(e) => set('reportedIssue', e.target.value)} placeholder="Qué le pasa, desde cuándo, si se golpeó o se mojó…" />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_ISSUES[isApple ? 'APPLE' : 'ANDROID'].map((issue) => (
                <button key={issue} type="button" className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-foreground" onClick={() => addIssue(issue)}>
                  {issue}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-sm border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-medium">3. Prueba de funciones</h2>
                <p className="text-sm text-muted-foreground">Probalo delante del cliente. Lo que no se pueda probar queda como “sin probar”.</p>
              </div>
              <div className="flex gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={() => markAll('OK')}>Todo funciona</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => markAll('NA')}>Nada probado</Button>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {checks.map((item) => {
                const value = results[item.key];
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 rounded-sm border border-border px-3 py-1.5 text-sm">
                    <span className={cn(value === 'FAIL' && 'text-destructive')}>{item.label}</span>
                    <span className="flex gap-1" role="radiogroup" aria-label={item.label}>
                      {([
                        { result: 'OK', icon: Check, label: 'Funciona' },
                        { result: 'FAIL', icon: X, label: 'Falla' },
                        { result: 'NA', icon: Ban, label: 'Sin probar' },
                      ] as const).map(({ result, icon: Icon, label }) => (
                        <button
                          key={result}
                          type="button"
                          role="radio"
                          aria-checked={value === result}
                          aria-label={label}
                          title={label}
                          onClick={() => setResults((current) => ({ ...current, [item.key]: result }))}
                          className={cn('grid size-7 place-items-center rounded-sm border', value === result ? RESULT_STYLE[result] : 'border-border text-muted-foreground/60 hover:text-foreground')}
                        >
                          <Icon className="size-3.5" />
                        </button>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">4. Estado físico</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {PHYSICAL_CONDITIONS.map((item) => (
                <label key={item.key} className={cn('flex items-center gap-2 rounded-sm border px-3 py-2 text-sm', physical[item.key] ? 'border-warning/50 bg-warning/10' : 'border-border')}>
                  <input type="checkbox" checked={physical[item.key] ?? false} onChange={(e) => setPhysical((current) => ({ ...current, [item.key]: e.target.checked }))} />
                  {item.label}
                </label>
              ))}
            </div>
            <Field label="Observaciones">
              <Textarea rows={2} value={form.observations} onChange={(e) => set('observations', e.target.value)} placeholder="Ej. rayón en esquina superior izquierda, falta tornillo inferior…" />
            </Field>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-4 lg:self-start">
          <section className="space-y-4 rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">5. Trabajo</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <Field label="Sucursal">
                <select className={selectClass} value={form.branchId} onChange={(e) => set('branchId', e.target.value)}>
                  {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </Field>
              <Field label="Prioridad">
                <select className={selectClass} value={form.priority} onChange={(e) => set('priority', e.target.value as RepairPriority)}>
                  <option value="NORMAL">Normal</option>
                  <option value="URGENT">Urgente</option>
                </select>
              </Field>
            </div>
            <Field label="Técnico">
              <Input value={form.technicianName} onChange={(e) => set('technicianName', e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isWarranty} onChange={(e) => set('isWarranty', e.target.checked)} />
              Es una garantía nuestra (sin cargo)
            </label>
            {!form.isWarranty ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Field label="Presupuesto (ARS)" hint="Vacío si primero hay que diagnosticar.">
                  <Input type="number" min={0} step="0.01" value={form.estimateAmount} onChange={(e) => set('estimateAmount', e.target.value)} />
                </Field>
                <Field label="Seña a cobrar (ARS)" hint="Se cobra al crear la orden.">
                  <Input type="number" min={0} step="0.01" value={form.depositAmount} onChange={(e) => set('depositAmount', e.target.value)} />
                </Field>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <Field label="Fecha prometida">
                <Input type="date" value={form.promisedAt} onChange={(e) => set('promisedAt', e.target.value)} />
              </Field>
              <Field label="Garantía (días)">
                <Input type="number" min={0} max={3650} value={form.warrantyDays} onChange={(e) => set('warrantyDays', e.target.value)} />
              </Field>
            </div>
          </section>
          {error ? <Notice>{error}</Notice> : null}
          <Button type="submit" variant="lime" className="h-11 w-full" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : null} Crear orden e imprimir comprobante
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
