'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';

import { DeviceImage } from '@/components/apple/device-image';
import { Field, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { useWarrantySettings } from '@/components/apple/hooks';
import { EMPTY_IMEI_CHECK, ImeiCheckPanel, imeiCheckError, toImeiCheckInput, type ImeiCheckState } from '@/components/apple/imei-check-panel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  APPLE_CAPACITIES,
  APPLE_COLORS,
  APPLE_MODELS,
  CONDITION_LABELS,
  ars,
  isValidImei,
  toArs,
} from '@/lib/apple';
import {
  APPLE_CATEGORIES,
  appleModelImage,
  catalogModelsFor,
  categoryInfo,
  findAppleColor,
  findAppleModel,
  guessCategory,
  modelCategory,
  type AppleCategory,
} from '@/lib/apple-catalog';
import { useAuthSession } from '@/hooks/use-auth-session';
import { canSeeCosts } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import {
  devicesService,
  type Device,
  type DeviceCondition,
  type DeviceGrade,
  type DeviceInput,
} from '@/services/apple/apple.service';
import type { Warehouse } from '@/services/inventory/warehouses.service';

interface FormState {
  imei: string;
  serialNumber: string;
  model: string;
  capacity: string;
  color: string;
  condition: DeviceCondition;
  grade: string;
  batteryHealth: string;
  costUsd: string;
  priceUsd: string;
  wholesalePriceUsd: string;
  warehouseId: string;
  supplier: string;
  warrantyDays: string;
  origin: 'PURCHASE' | 'CONSIGNMENT';
  notes: string;
  hiddenFromStore: boolean;
}

const EMPTY: FormState = {
  imei: '',
  serialNumber: '',
  model: '',
  capacity: '',
  color: '',
  condition: 'NEW_SEALED',
  grade: '',
  batteryHealth: '',
  costUsd: '',
  priceUsd: '',
  wholesalePriceUsd: '',
  warehouseId: '',
  supplier: '',
  warrantyDays: '',
  origin: 'PURCHASE',
  notes: '',
  hiddenFromStore: false,
};

function fromDevice(device: Device & { notes?: string | null }): FormState {
  return {
    imei: device.imei ?? '',
    serialNumber: device.serial_number ?? '',
    model: device.model,
    capacity: device.capacity ?? '',
    color: device.color ?? '',
    condition: device.condition,
    grade: device.grade ?? '',
    batteryHealth: device.battery_health?.toString() ?? '',
    costUsd: device.cost_usd === undefined ? '' : Number(device.cost_usd).toString(),
    priceUsd: Number(device.price_usd).toString(),
    wholesalePriceUsd: device.wholesale_price_usd ? Number(device.wholesale_price_usd).toString() : '',
    warehouseId: device.warehouse?.id ?? '',
    supplier: device.supplier ?? '',
    warrantyDays: device.warranty_days?.toString() ?? '',
    origin: device.origin === 'CONSIGNMENT' ? 'CONSIGNMENT' : 'PURCHASE',
    notes: device.notes ?? '',
    hiddenFromStore: device.hidden_from_store ?? false,
  };
}

export function DeviceFormDialog({
  open,
  onOpenChange,
  device,
  warehouses,
  rate,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device?: (Device & { notes?: string | null }) | null;
  warehouses: Warehouse[];
  rate: number | null;
  onSaved: (device: Device) => void;
}) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keepOpen, setKeepOpen] = useState(false);
  const [category, setCategory] = useState<AppleCategory>('IPHONE');
  const [imeiCheck, setImeiCheck] = useState<ImeiCheckState>(EMPTY_IMEI_CHECK);
  const warrantySettings = useWarrantySettings();
  const { user } = useAuthSession();
  const showCosts = canSeeCosts(user);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setError(null);
      setImeiCheck(EMPTY_IMEI_CHECK);
      setForm(device ? fromDevice(device) : { ...EMPTY, warehouseId: warehouses.find((w) => w.is_main)?.id ?? warehouses[0]?.id ?? '' });
      if (device) setCategory(guessCategory(device.model));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, device, warehouses]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));
  const imeiDigits = form.imei.replace(/\D/g, '');
  const imeiError = imeiDigits && !isValidImei(imeiDigits) ? (imeiDigits.length === 15 ? 'El dígito verificador no coincide: revisá el IMEI.' : `Tiene ${imeiDigits.length} dígitos, deben ser 15.`) : null;
  const isNew = form.condition === 'NEW_SEALED' || form.condition === 'NEW_OPEN';
  // Used units are where stolen phones show up: the theft check is mandatory for them.
  const checkRequired = !device && !isNew && Boolean(imeiDigits);
  const cost = Number(form.costUsd) || 0;
  const price = Number(form.priceUsd) || 0;
  const margin = showCosts && price > 0 && cost > 0 ? ((price - cost) / price) * 100 : null;
  // Without costs.read the cost can be entered once, when loading the device, never seen or edited.
  const costEditable = showCosts || !device;
  const catalogModel = findAppleModel(form.model);
  const catalogColor = findAppleColor(catalogModel, form.color);
  const activeCategory = catalogModel ? modelCategory(catalogModel) : category;
  const optionLabel = categoryInfo(activeCategory).optionLabel;
  const categoryModels = catalogModelsFor(activeCategory);
  const capacityOptions = catalogModel ? catalogModel.capacities : activeCategory === 'IPHONE' || activeCategory === 'IPAD' ? APPLE_CAPACITIES : [];
  const previewSrc = catalogModel ? appleModelImage(catalogModel, catalogColor) : null;

  function selectCategory(value: AppleCategory) {
    setCategory(value);
    // Switching family clears a model from another family.
    if (catalogModel && modelCategory(catalogModel) !== value) {
      setForm((current) => ({ ...current, model: '', color: '', capacity: '' }));
    }
  }

  function selectModel(value: string) {
    const match = findAppleModel(value);
    setForm((current) => {
      if (!match) return { ...current, model: value };
      // Keep color/capacity only when the new model offers them, so switching
      // iPhone 13 → 13 Pro never leaves "Rosa" (not a 13 Pro color) selected.
      const color = findAppleColor(match, current.color);
      return {
        ...current,
        model: value,
        color: color?.name ?? '',
        capacity: match.capacities.includes(current.capacity) ? current.capacity : '',
      };
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (imeiError) return setError(imeiError);
    if (!imeiDigits && !form.serialNumber.trim()) return setError('Indicá el IMEI o el número de serie.');
    const checkProblem = !device && imeiDigits ? imeiCheckError(imeiCheck, checkRequired) : null;
    if (checkProblem) return setError(checkProblem);
    setSaving(true);
    setError(null);
    const input: DeviceInput = {
      imei: imeiDigits || undefined,
      serialNumber: form.serialNumber.trim() || undefined,
      model: form.model.trim(),
      capacity: form.capacity || undefined,
      color: form.color || undefined,
      condition: form.condition,
      grade: !isNew && form.grade ? (form.grade as DeviceGrade) : undefined,
      batteryHealth: form.batteryHealth ? Number(form.batteryHealth) : undefined,
      costUsd: costEditable ? cost : undefined,
      priceUsd: price,
      wholesalePriceUsd: form.wholesalePriceUsd ? Number(form.wholesalePriceUsd) : undefined,
      warehouseId: form.warehouseId || undefined,
      origin: form.origin,
      supplier: form.supplier.trim() || undefined,
      warrantyDays: form.warrantyDays ? Number(form.warrantyDays) : device ? null : undefined,
      notes: form.notes.trim() || undefined,
      hiddenFromStore: form.hiddenFromStore,
      imeiCheck: !device && imeiDigits ? toImeiCheckInput(imeiCheck) : undefined,
    };
    try {
      const saved = device ? await devicesService.update(device.id, input) : await devicesService.create(input);
      onSaved(saved);
      if (!device && keepOpen) {
        // Same batch: keep model, prices and supplier; clear identity fields.
        setForm((current) => ({ ...current, imei: '', serialNumber: '', batteryHealth: '', notes: '' }));
        setImeiCheck((current) => ({ ...EMPTY_IMEI_CHECK, sellerName: current.sellerName, sellerDocument: current.sellerDocument }));
        window.setTimeout(() => document.getElementById('device-imei')?.focus(), 0);
      } else {
        onOpenChange(false);
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{device ? 'Editar equipo' : 'Cargar equipo'}</DialogTitle>
            <DialogDescription>Escaneá el IMEI con la pistola o la cámara, o escribilo. Validamos el dígito verificador para evitar errores.</DialogDescription>
          </DialogHeader>

          <datalist id="apple-models">
            {(activeCategory === 'IPHONE' ? APPLE_MODELS : categoryModels.map((model) => model.name)).map((model) => <option key={model} value={model} />)}
          </datalist>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de equipo">
            {APPLE_CATEGORIES.map((entry) => (
              <button
                key={entry.value}
                type="button"
                aria-pressed={activeCategory === entry.value}
                onClick={() => selectCategory(entry.value)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-sm transition-colors',
                  activeCategory === entry.value ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
                )}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <datalist id="apple-colors">{APPLE_COLORS.map((color) => <option key={color} value={color} />)}</datalist>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="IMEI" error={imeiError} hint={imeiDigits.length === 15 && !imeiError ? 'IMEI válido ✓' : 'Marcá *#06# en el equipo para verlo.'}>
              <Input id="device-imei" autoFocus inputMode="numeric" value={form.imei} onChange={(e) => set('imei', e.target.value)} placeholder="35 123456 789012 3" className="font-mono" />
            </Field>
            <Field label="Número de serie" hint={activeCategory === 'MAC' || activeCategory === 'AIRPODS' ? 'Obligatorio: este equipo no tiene IMEI.' : 'Obligatorio si no tiene IMEI (Mac, AirPods, iPad/Watch Wi-Fi).'}>
              <Input value={form.serialNumber} onChange={(e) => set('serialNumber', e.target.value.toUpperCase())} className="font-mono" />
            </Field>
            <div className="flex gap-4 sm:col-span-2">
              <DeviceImage src={previewSrc} device={{ model: form.model }} size="lg" className="hidden sm:flex" />
              <div className="min-w-0 flex-1 space-y-3">
                <Field label="Modelo">
                  <Input
                    required
                    list="apple-models"
                    value={form.model}
                    onChange={(e) => selectModel(e.target.value)}
                    onBlur={() => catalogModel && catalogModel.name !== form.model && set('model', catalogModel.name)}
                    placeholder={categoryModels[0]?.name ?? 'iPhone 15 Pro'}
                  />
                </Field>
                {catalogModel ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Color: <span className="font-medium text-foreground">{catalogColor?.name ?? 'elegí uno'}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {catalogModel.colors.map((color) => (
                        <button
                          key={color.key}
                          type="button"
                          title={color.name}
                          aria-label={color.name}
                          aria-pressed={catalogColor?.key === color.key}
                          onClick={() => set('color', color.name)}
                          className={cn(
                            'flex items-center gap-1.5 rounded-full border px-1 py-1 pr-2.5 text-xs transition-colors',
                            catalogColor?.key === color.key ? 'border-foreground bg-muted' : 'border-border hover:border-foreground/40',
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={appleModelImage(catalogModel, color)} alt="" className="size-6 rounded-full bg-white object-contain" />
                          <span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: color.hex }} />
                          {color.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            {optionLabel && (capacityOptions.length || form.capacity || !catalogModel) ? (
            <Field label={optionLabel}>
              {catalogModel && capacityOptions.length ? (
                <div className="flex flex-wrap gap-2">
                  {capacityOptions.map((capacity) => (
                    <button
                      key={capacity}
                      type="button"
                      aria-pressed={form.capacity === capacity}
                      onClick={() => set('capacity', form.capacity === capacity ? '' : capacity)}
                      className={cn(
                        'rounded-sm border px-3 py-1.5 text-sm transition-colors',
                        form.capacity === capacity ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
                      )}
                    >
                      {capacity}
                    </button>
                  ))}
                </div>
              ) : (
                capacityOptions.length ? (
                  <select className={selectClass} value={form.capacity} onChange={(e) => set('capacity', e.target.value)}>
                    <option value="">—</option>
                    {[...new Set([...capacityOptions, ...(form.capacity ? [form.capacity] : [])])].map((capacity) => <option key={capacity}>{capacity}</option>)}
                  </select>
                ) : (
                  <Input value={form.capacity} onChange={(e) => set('capacity', e.target.value)} placeholder={activeCategory === 'WATCH' ? '45 mm' : '512 GB'} />
                )
              )}
            </Field>
            ) : null}
            <Field label="Color" hint={catalogModel ? 'Elegilo arriba o escribí otro.' : undefined}>
              <Input list="apple-colors" value={form.color} onChange={(e) => set('color', e.target.value)} />
            </Field>
            <Field label="Condición">
              <select className={selectClass} value={form.condition} onChange={(e) => set('condition', e.target.value as DeviceCondition)}>
                {Object.entries(CONDITION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Grado">
                <select className={selectClass} value={form.grade} disabled={isNew} onChange={(e) => set('grade', e.target.value)}>
                  <option value="">—</option>
                  {['A+', 'A', 'B', 'C'].map((grade) => <option key={grade}>{grade}</option>)}
                </select>
              </Field>
              <Field label="Batería %">
                <Input type="number" min={0} max={100} value={form.batteryHealth} onChange={(e) => set('batteryHealth', e.target.value)} placeholder={isNew ? '100' : '85'} />
              </Field>
            </div>
          </div>

          {!device && imeiDigits ? (
            <ImeiCheckPanel imei={imeiDigits} model={form.model} value={imeiCheck} onChange={setImeiCheck} required={checkRequired} />
          ) : null}

          <div className="rounded-sm border border-border p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Precios en dólares</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {costEditable ? (
                <Field label="Costo USD">
                  <Input required type="number" min={0} step="0.01" value={form.costUsd} onChange={(e) => set('costUsd', e.target.value)} />
                </Field>
              ) : null}
              <Field label="Precio venta USD" hint={rate && price ? `≈ ${ars(toArs(price, rate))}` : undefined}>
                <Input required type="number" min={0} step="0.01" value={form.priceUsd} onChange={(e) => set('priceUsd', e.target.value)} />
              </Field>
              <Field label="Precio mayorista USD" hint="Para revendedores.">
                <Input type="number" min={0} step="0.01" value={form.wholesalePriceUsd} onChange={(e) => set('wholesalePriceUsd', e.target.value)} />
              </Field>
            </div>
            {margin !== null ? (
              <p className={`mt-3 text-sm ${margin < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                Ganancia: USD {(price - cost).toFixed(2)} · margen {margin.toFixed(1)}%
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Depósito">
              <select className={selectClass} value={form.warehouseId} onChange={(e) => set('warehouseId', e.target.value)}>
                <option value="">Sin asignar</option>
                {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
              </select>
            </Field>
            <Field label="Proveedor">
              <Input value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
            </Field>
            <Field
              label="Garantía (días)"
              hint={
                warrantySettings
                  ? `Vacío = la del negocio para ${CONDITION_LABELS[form.condition].toLowerCase()}: ${warrantySettings.days[form.condition]} días.`
                  : 'Vacío = la garantía configurada del negocio.'
              }
            >
              <Input type="number" min={0} max={3650} value={form.warrantyDays} onChange={(e) => set('warrantyDays', e.target.value)} placeholder={warrantySettings ? String(warrantySettings.days[form.condition]) : ''} />
            </Field>
            <Field label="Origen">
              <select className={selectClass} value={form.origin} onChange={(e) => set('origin', e.target.value as FormState['origin'])}>
                <option value="PURCHASE">Compra</option>
                <option value="CONSIGNMENT">Consignación</option>
              </select>
            </Field>
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="mt-0.5" checked={form.hiddenFromStore} onChange={(e) => set('hiddenFromStore', e.target.checked)} />
              <span>
                Ocultar de la tienda online
                <span className="block text-xs text-muted-foreground">Por ejemplo, si lo tenés apartado para un cliente. Solo aplica si la tienda muestra equipos.</span>
              </span>
            </label>
            <Field label="Notas" className="sm:col-span-2">
              <Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Detalles estéticos, accesorios incluidos…" />
            </Field>
          </div>

          {error ? <Notice>{error}</Notice> : null}

          <DialogFooter className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {!device ? (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={keepOpen} onChange={(e) => setKeepOpen(e.target.checked)} />
                Cargar otro igual (mismo lote)
              </label>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" variant="lime" disabled={saving}>
                {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
                {device ? 'Guardar cambios' : 'Cargar equipo'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
