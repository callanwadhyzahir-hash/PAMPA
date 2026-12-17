'use client';

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, ChevronDown, LoaderCircle, Printer, UserRound } from 'lucide-react';

import { Field, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { LoadingState } from '@/components/pampa-ui';
import { PatternInput } from '@/components/repairs/pattern-lock';
import { VoiceIntake } from '@/components/repairs/voice-intake';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { isValidImei } from '@/lib/apple';
import {
  ACCESSORY_PICKS,
  COMMON_ISSUES,
  LOCK_LABELS,
  PHYSICAL_CONDITIONS,
  checksFor,
  deviceSuggestions,
  splitDevice,
  type CheckResult,
} from '@/lib/repairs';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import { devicesService, repairsService, type LockType, type RepairPriority, type RepairVoiceFields } from '@/services/apple/apple.service';
import { clientsService, type Client } from '@/services/commercial/clients.service';

function clientLabel(client: Client) {
  return client.business_name || [client.first_name, client.last_name].filter(Boolean).join(' ') || client.code;
}

/** A local number without area code can't receive WhatsApp. */
function phoneProblem(phone: string): string | null {
  if (!phone.trim() || phone.trim().startsWith('+')) return null;
  const digits = phone.replace(/\D/g, '').replace(/^0/, '');
  return digits.length < 10 ? 'Falta el código de área (ej. 11 2345 6789).' : null;
}

const pad = (value: number) => String(value).padStart(2, '0');

function dayFromNow(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const DUE_PICKS = [
  { days: 0, label: 'Hoy' },
  { days: 1, label: 'Mañana' },
  { days: 3, label: '3 días' },
  { days: 7, label: '1 semana' },
];

const CHIP_TONE = {
  primary: 'border-primary bg-primary/15 text-primary',
  danger: 'border-destructive/50 bg-destructive/10 text-destructive',
  success: 'border-success/50 bg-success-bg text-success',
};

/** Big tap target: the on/off option used all over the intake form. */
function Chip({ active, tone = 'primary', onClick, children }: { active: boolean; tone?: keyof typeof CHIP_TONE; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'min-h-9 rounded-full border px-3 py-1.5 text-sm transition-colors',
        active ? cn(CHIP_TONE[tone], 'font-medium') : 'border-border text-muted-foreground hover:border-primary hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function ChipGroup({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
        {hint ? <span className="ml-1 font-normal normal-case tracking-normal">{hint}</span> : null}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

const TOUCH_QUERY = '(pointer: coarse)';

function subscribeTouch(onChange: () => void) {
  const query = window.matchMedia(TOUCH_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Phones and tablets usually have no printer: they save without printing by default. */
function useTouchDevice() {
  return useSyncExternalStore(subscribeTouch, () => window.matchMedia(TOUCH_QUERY).matches, () => false);
}

const toggled = (items: string[], key: string) => (items.includes(key) ? items.filter((value) => value !== key) : [...items, key]);
const union = (current: string[], added: string[]) => [...new Set([...current, ...added])];
const splitList = (text: string) => text.split(',').map((item) => item.trim()).filter(Boolean);

function NewRepairPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const isTouch = useTouchDevice();
  const vertical = user?.company.businessVertical;
  const isApple = vertical === 'APPLE';
  const checks = checksFor(vertical);
  const devices = useMemo(() => deviceSuggestions(vertical), [vertical]);
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [clientResults, setClientResults] = useState<Client[]>([]);
  const [client, setClient] = useState<Client | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    device: '',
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
    warrantyDays: '30',
    priority: 'NORMAL' as RepairPriority,
    lockType: 'NONE' as LockType,
    lockCode: '',
    observations: '',
  });
  const [powersOn, setPowersOn] = useState<boolean | null>(null);
  const [accountLinked, setAccountLinked] = useState(false);
  const [failing, setFailing] = useState<string[]>([]);
  const [restWorks, setRestWorks] = useState(false);
  const [physical, setPhysical] = useState<string[]>([]);
  const [showMore, setShowMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [lockKnown, setLockKnown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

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
        const buyer = device.sale?.client;
        setDeviceId(device.id);
        setForm((current) => ({
          ...current,
          device: [device.model, device.capacity].filter(Boolean).join(' '),
          imei: device.imei ?? '',
          deviceColor: device.color ?? '',
          ...(buyer
            ? {
                customerName: buyer.business_name || [buyer.first_name, buyer.last_name].filter(Boolean).join(' '),
                customerPhone: buyer.phone ?? '',
              }
            : {}),
        }));
      })
      .catch(() => undefined);
  }, [searchParams]);

  // Typing the name or the phone also looks for a returning customer.
  useEffect(() => {
    const term = clientSearch.trim();
    let active = true;
    const timer = window.setTimeout(
      () => {
        if (term.length < 3) {
          setClientResults([]);
          return;
        }
        clientsService
          .list(term)
          .then((items) => {
            if (active) setClientResults(items.slice(0, 4));
          })
          .catch(() => {
            if (active) setClientResults([]);
          });
      },
      term.length < 3 ? 0 : 250,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [clientSearch]);

  const imeiDigits = form.imei.replace(/\D/g, '');
  const imeiError = imeiDigits && !isValidImei(imeiDigits) ? 'IMEI inválido: revisalo (marcá *#06#).' : null;
  const phoneError = phoneProblem(form.customerPhone);
  const issues = splitList(form.reportedIssue);
  const accessories = splitList(form.accessories);

  function pickClient(item: Client) {
    setClient(item);
    setForm((current) => ({
      ...current,
      customerPhone: item.phone || current.customerPhone,
      customerEmail: current.customerEmail || item.email || '',
    }));
    setClientSearch('');
    setClientResults([]);
  }

  /** Fills in only what was said: a second dictation adds to the first. */
  function applyVoice(said: RepairVoiceFields) {
    if (said.customerName && client && clientLabel(client).toLowerCase() !== said.customerName.toLowerCase()) setClient(null);
    setForm((current) => ({
      ...current,
      customerName: said.customerName ?? current.customerName,
      customerPhone: said.customerPhone ?? current.customerPhone,
      device: said.device ?? current.device,
      reportedIssue: union(splitList(current.reportedIssue), said.issues).join(', '),
      accessories: union(splitList(current.accessories), said.accessories).join(', '),
      ...(said.lockType ? { lockType: said.lockType, lockCode: said.lockCode ?? '' } : {}),
      estimateAmount: said.estimateAmount === null ? current.estimateAmount : String(said.estimateAmount),
      depositAmount: said.depositAmount === null ? current.depositAmount : String(said.depositAmount),
      promisedAt: said.promisedAt ?? current.promisedAt,
      priority: said.urgent === null ? current.priority : said.urgent ? 'URGENT' : 'NORMAL',
      isWarranty: said.isWarranty ?? current.isWarranty,
      imei: said.imei ?? current.imei,
      deviceColor: said.deviceColor ?? current.deviceColor,
      technicianName: said.technicianName ?? current.technicianName,
      observations: said.observations ?? current.observations,
    }));
    if (said.lockType) setLockKnown(true);
    if (said.powersOn !== null) setPowersOn(said.powersOn);
    const failed = said.failing.filter((key) => checks.some((item) => item.key === key));
    setFailing((current) => union(current, failed));
    setPhysical((current) => union(current, said.physical.filter((key) => PHYSICAL_CONDITIONS.some((item) => item.key === key))));
    // Anything filled in under "Más datos" has to be seen before confirming.
    if (failed.length || said.imei || said.deviceColor || said.technicianName || said.observations || said.isWarranty) setShowMore(true);
    // Offers the returning customer, same as typing.
    const search = said.customerPhone ?? said.customerName;
    if (search) setClientSearch(search);
    setError(null);
  }

  const missing = [
    !client && form.customerName.trim().length < 2 ? 'nombre del cliente' : null,
    !form.customerPhone.trim() ? 'WhatsApp' : phoneError ? 'código de área del WhatsApp' : null,
    splitDevice(form.device).model.length < 2 ? 'equipo' : null,
    form.reportedIssue.trim().length < 3 ? 'qué le pasa' : null,
    powersOn === null ? 'si enciende' : null,
    form.lockType === 'NONE'
      ? lockKnown ? null : 'si tiene clave'
      : !form.lockCode.trim() ? (form.lockType === 'PATTERN' ? 'dibujar el patrón' : 'la clave') : null,
    imeiError ? 'revisar el IMEI' : null,
  ].filter((item): item is string => item !== null);

  async function submit(print: boolean) {
    if (saving || dictating) return;
    const device = splitDevice(form.device);
    if (!client && form.customerName.trim().length < 2) return setError('Falta el nombre del cliente.');
    if (phoneError) return setError(`WhatsApp: ${phoneError}`);
    if (device.model.length < 2) return setError('Falta el modelo del equipo.');
    if (form.reportedIssue.trim().length < 3) return setError('Falta indicar qué le pasa al equipo.');
    if (powersOn === null) return setError('Indicá si el equipo enciende.');
    if (form.lockType !== 'NONE' && !form.lockCode.trim()) {
      return setError(form.lockType === 'PATTERN' ? 'Dibujá el patrón de desbloqueo.' : 'Ingresá el código de desbloqueo.');
    }
    if (form.lockType === 'PATTERN' && form.lockCode.split('-').length < 4) return setError('El patrón debe unir al menos 4 puntos.');
    if (imeiError) {
      setShowMore(true);
      return setError(imeiError);
    }
    setSaving(true);
    setError(null);
    const checklist: Record<string, boolean | string> = { enciende: powersOn ? 'OK' : 'FAIL', cuentaVinculada: accountLinked };
    for (const item of checks) {
      // Never claim something works unless the clerk said it was tested.
      const result: CheckResult = failing.includes(item.key) ? 'FAIL' : restWorks && powersOn ? 'OK' : 'NA';
      checklist[item.key] = result;
    }
    for (const key of physical) checklist[`fis_${key}`] = true;
    if (form.observations.trim()) checklist.observaciones = form.observations.trim();
    try {
      const created = await repairsService.create({
        clientId: client?.id,
        customerName: client ? undefined : form.customerName.trim(),
        customerPhone: form.customerPhone.trim() || undefined,
        customerEmail: form.customerEmail.trim() || undefined,
        deviceId: deviceId ?? undefined,
        deviceBrand: device.brand,
        deviceModel: device.model,
        imei: imeiDigits || undefined,
        deviceColor: form.deviceColor.trim() || undefined,
        accessories: form.accessories.trim() || undefined,
        reportedIssue: form.reportedIssue.trim(),
        intakeChecklist: checklist,
        lockType: form.lockType,
        lockCode: form.lockType === 'NONE' ? undefined : form.lockCode.trim(),
        priority: form.priority,
        technicianName: form.technicianName.trim() || undefined,
        estimateAmount: form.estimateAmount && !form.isWarranty ? Number(form.estimateAmount) : undefined,
        promisedAt: form.promisedAt ? new Date(`${form.promisedAt}T19:00:00`).toISOString() : undefined,
        branchId: form.branchId || undefined,
        isWarranty: form.isWarranty,
        warrantyDays: form.warrantyDays ? Number(form.warrantyDays) : undefined,
      });
      const deposit = Number(form.depositAmount);
      router.push(`/dashboard/repairs/${created.id}?created=1${print ? '&print=1' : ''}${deposit > 0 && !form.isWarranty ? `&deposit=${deposit}` : ''}`);
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <PageContainer className="max-w-3xl space-y-4">
      <div>
        <Link href="/dashboard/repairs" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Servicio técnico
        </Link>
        <SectionTitle size="page" title="Ingreso de equipo" />
      </div>

      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void submit(!isTouch);
        }}
        noValidate className="space-y-4">
        {hasPermission(user, 'ai.use') ? <VoiceIntake missing={missing} onFields={applyVoice} onBusyChange={setDictating} /> : null}
        <section className="space-y-3 rounded-sm border border-border bg-card p-4" aria-label="Cliente">
          <div className="grid gap-3 sm:grid-cols-2">
            {client ? (
              <div className="flex items-center justify-between self-end rounded-sm bg-secondary/50 px-3 py-1">
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <UserRound className="size-4 shrink-0" />
                  <span className="truncate">{clientLabel(client)}</span>
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setClient(null)}>Cambiar</Button>
              </div>
            ) : (
              <Field label="Cliente">
                <Input
                  autoFocus
                  autoComplete="off"
                  value={form.customerName}
                  onChange={(e) => {
                    set('customerName', e.target.value);
                    setClientSearch(e.target.value);
                  }}
                  placeholder="Nombre y apellido"
                />
              </Field>
            )}
            <Field label="WhatsApp" error={form.customerPhone.replace(/\D/g, '').length >= 6 ? phoneError : null}>
              <Input
                type="tel"
                autoComplete="off"
                value={form.customerPhone}
                onChange={(e) => {
                  set('customerPhone', e.target.value);
                  if (!client) setClientSearch(e.target.value);
                }}
                placeholder="11 2345 6789"
              />
            </Field>
          </div>
          {!client && clientResults.length ? (
            <ChipGroup label="¿Ya es cliente?">
              {clientResults.map((item) => (
                <Chip key={item.id} active={false} onClick={() => pickClient(item)}>
                  {clientLabel(item)}{item.phone ? ` · ${item.phone}` : ''}
                </Chip>
              ))}
            </ChipGroup>
          ) : null}
        </section>

        <section className="space-y-4 rounded-sm border border-border bg-card p-4" aria-label="Equipo">
          <datalist id="repair-devices">{devices.map((device) => <option key={device} value={device} />)}</datalist>
          <Field label="Equipo">
            <Input
              list="repair-devices"
              autoComplete="off"
              value={form.device}
              onChange={(e) => set('device', e.target.value)}
              placeholder={isApple ? 'iPhone 13' : 'Samsung Galaxy A54, Moto G54, iPhone 13…'}
            />
          </Field>
          <div className="space-y-2">
            <Field label="¿Qué le pasa?">
              <Input autoComplete="off" value={form.reportedIssue} onChange={(e) => set('reportedIssue', e.target.value)} placeholder="Tocá una opción o escribí la falla" />
            </Field>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fallas frecuentes">
              {COMMON_ISSUES[isApple ? 'APPLE' : 'ANDROID'].map((issue) => (
                <Chip key={issue} active={issues.includes(issue)} onClick={() => set('reportedIssue', toggled(issues, issue).join(', '))}>{issue}</Chip>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ChipGroup label="¿Enciende?">
              <Chip active={powersOn === true} tone="success" onClick={() => setPowersOn(true)}>Sí, enciende</Chip>
              <Chip active={powersOn === false} tone="danger" onClick={() => setPowersOn(false)}>No enciende</Chip>
            </ChipGroup>
            <ChipGroup label="Desbloqueo">
              {(Object.keys(LOCK_LABELS) as LockType[]).map((type) => (
                <Chip
                  key={type}
                  active={form.lockType === type}
                  onClick={() => {
                    setLockKnown(true);
                    setForm((current) => ({ ...current, lockType: type, lockCode: current.lockType === type ? current.lockCode : '' }));
                  }}
                >
                  {LOCK_LABELS[type]}
                </Chip>
              ))}
            </ChipGroup>
          </div>
          {form.lockType === 'PATTERN' ? (
            <PatternInput value={form.lockCode} onChange={(value) => set('lockCode', value)} />
          ) : form.lockType !== 'NONE' ? (
            <Input
              key={form.lockType}
              autoFocus={!form.lockCode}
              value={form.lockCode}
              onChange={(e) => set('lockCode', e.target.value)}
              inputMode={form.lockType === 'PIN' ? 'numeric' : 'text'}
              className="max-w-xs font-mono"
              autoComplete="off"
              aria-label={LOCK_LABELS[form.lockType]}
              placeholder={form.lockType === 'PIN' ? '1234' : 'Contraseña'}
            />
          ) : null}
          <ChipGroup label="Daños a la vista">
            {PHYSICAL_CONDITIONS.map((item) => (
              <Chip key={item.key} tone="danger" active={physical.includes(item.key)} onClick={() => setPhysical(toggled(physical, item.key))}>{item.label}</Chip>
            ))}
          </ChipGroup>
          <ChipGroup label="Deja con el equipo">
            {ACCESSORY_PICKS.map((item) => (
              <Chip key={item} active={accessories.includes(item)} onClick={() => set('accessories', toggled(accessories, item).join(', '))}>{item}</Chip>
            ))}
          </ChipGroup>
        </section>

        <section className="space-y-3 rounded-sm border border-border bg-card p-4" aria-label="Trabajo">
          {form.isWarranty ? (
            <p className="text-sm text-success">Garantía nuestra: sin cargo.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Presupuesto ($)">
                <Input type="number" inputMode="decimal" min={0} step="0.01" value={form.estimateAmount} onChange={(e) => set('estimateAmount', e.target.value)} placeholder="Vacío = a confirmar" />
              </Field>
              <Field label="Seña ($)">
                <Input type="number" inputMode="decimal" min={0} step="0.01" value={form.depositAmount} onChange={(e) => set('depositAmount', e.target.value)} placeholder="Sin seña" />
              </Field>
            </div>
          )}
          <ChipGroup label="¿Para cuándo?">
            {DUE_PICKS.map((pick) => {
              const day = dayFromNow(pick.days);
              return (
                <Chip key={pick.days} active={form.promisedAt === day} onClick={() => set('promisedAt', form.promisedAt === day ? '' : day)}>{pick.label}</Chip>
              );
            })}
            <Input type="date" className="h-9 w-40" aria-label="Otra fecha" value={form.promisedAt} onChange={(e) => set('promisedAt', e.target.value)} />
            <Chip active={form.priority === 'URGENT'} tone="danger" onClick={() => set('priority', form.priority === 'URGENT' ? 'NORMAL' : 'URGENT')}>Urgente</Chip>
          </ChipGroup>
          {branches.length > 1 ? (
            <Field label="Sucursal">
              <select className={selectClass} value={form.branchId} onChange={(e) => set('branchId', e.target.value)}>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </Field>
          ) : null}
        </section>

        <section className="rounded-sm border border-border bg-card">
          <button type="button" aria-expanded={showMore} onClick={() => setShowMore(!showMore)} className="flex w-full items-center justify-between gap-2 p-4 text-left text-sm">
            <span>
              <span className="font-medium">Más datos</span>{' '}
              <span className="text-muted-foreground">(opcional: prueba de funciones, IMEI, técnico, garantía…)</span>
            </span>
            <ChevronDown className={cn('size-4 shrink-0 transition-transform', showMore && 'rotate-180')} />
          </button>
          {showMore ? (
            <div className="space-y-4 border-t border-border p-4">
              <ChipGroup label="¿Qué no funciona?" hint="Tocá solo lo que falla.">
                {checks.map((item) => (
                  <Chip key={item.key} tone="danger" active={failing.includes(item.key)} onClick={() => setFailing(toggled(failing, item.key))}>{item.label}</Chip>
                ))}
              </ChipGroup>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" disabled={powersOn === false} checked={restWorks && powersOn !== false} onChange={(e) => setRestWorks(e.target.checked)} />
                Probé todo lo demás y funciona
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={accountLinked} onChange={(e) => setAccountLinked(e.target.checked)} />
                {isApple ? 'Tiene iCloud activo' : 'Tiene cuenta Google activa'}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isWarranty} onChange={(e) => set('isWarranty', e.target.checked)} />
                Es una garantía nuestra (sin cargo)
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="IMEI" error={imeiError} hint="Marcá *#06#">
                  <Input inputMode="numeric" className="font-mono" value={form.imei} onChange={(e) => set('imei', e.target.value)} />
                </Field>
                <Field label="Color">
                  <Input value={form.deviceColor} onChange={(e) => set('deviceColor', e.target.value)} />
                </Field>
                <Field label="Otros accesorios">
                  <Input value={form.accessories} onChange={(e) => set('accessories', e.target.value)} placeholder="Ninguno" />
                </Field>
                <Field label="Observaciones">
                  <Input value={form.observations} onChange={(e) => set('observations', e.target.value)} placeholder="Ej. falta un tornillo" />
                </Field>
                <Field label="Técnico">
                  <Input value={form.technicianName} onChange={(e) => set('technicianName', e.target.value)} />
                </Field>
                <Field label="Garantía (días)">
                  <Input type="number" min={0} max={3650} value={form.warrantyDays} onChange={(e) => set('warrantyDays', e.target.value)} />
                </Field>
                <Field label="Email">
                  <Input type="email" value={form.customerEmail} onChange={(e) => set('customerEmail', e.target.value)} />
                </Field>
              </div>
            </div>
          ) : null}
        </section>

        <div className="sticky bottom-0 z-10 space-y-2 bg-background py-3">
          {error ? <Notice>{error}</Notice> : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" variant="lime" className="h-12 w-full text-base sm:w-auto sm:flex-1" disabled={saving || dictating}>
              {saving ? <LoaderCircle className="size-5 animate-spin" /> : isTouch ? <Check className="size-5" /> : <Printer className="size-5" />}{' '}
              {saving ? 'Creando…' : isTouch ? 'Crear orden' : 'Crear e imprimir'}
            </Button>
            <Button type="button" variant="outline" className="h-11 w-full sm:h-12 sm:w-auto" disabled={saving || dictating} onClick={() => void submit(isTouch)}>
              {isTouch ? <Printer className="size-4" /> : <Check className="size-4" />} {isTouch ? 'Crear e imprimir' : 'Crear sin imprimir'}
            </Button>
          </div>
        </div>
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
