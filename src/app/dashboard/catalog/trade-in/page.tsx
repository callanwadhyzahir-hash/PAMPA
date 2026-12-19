'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { appleModelImage, catalogModelsFor } from '@/lib/apple-catalog';
import { storePublicUrl } from '@/lib/store-domains';
import { ApiError } from '@/services/api';
import { catalogService, tradeInSettingsService, type TradeInSettings } from '@/services/catalog/catalog.service';

const CONDITIONS: Array<[string, string]> = [
  ['IMPECABLE', 'Impecable'],
  ['COMO_NUEVO', 'Como nuevo'],
  ['MUY_BUENO', 'Muy bueno'],
  ['BUENO', 'Bueno'],
  ['CON_DETALLES', 'Con detalles'],
];
const BATTERY: Array<[string, string]> = [
  ['B95', '95% – 100%'],
  ['B90', '90% – 94%'],
  ['B85', '85% – 89%'],
  ['B82', '82% – 84%'],
  ['LOW', 'Menos de 82%'],
];
const ACCESSORIES: Array<[string, string]> = [
  ['BOX', 'Caja original'],
  ['CABLE', 'Cable original'],
  ['CHARGER', 'Cargador'],
];

/** iPhone only for now, newest first: the table reads like a price list. */
const MODELS = [...catalogModelsFor('IPHONE')].sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));

function toNumber(value: string) {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function NumberField({
  value,
  onChange,
  suffix,
  label,
}: {
  value: number | undefined;
  onChange: (value: number) => void;
  suffix?: string;
  label: string;
}) {
  return (
    <div className="relative">
      <Input
        aria-label={label}
        inputMode="decimal"
        value={value === undefined || value === 0 ? '' : String(value)}
        placeholder="—"
        onChange={(event) => onChange(toNumber(event.target.value))}
        className="h-9 pr-9 text-right tabular-nums"
      />
      {suffix ? (
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

export default function TradeInSettingsPage() {
  const [settings, setSettings] = useState<TradeInSettings | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([tradeInSettingsService.get(), catalogService.getOwn().catch(() => null)])
      .then(([result, catalog]) => {
        if (!active) return;
        setSettings(result);
        setSlug(catalog?.catalog?.slug ?? null);
      })
      .catch((reason: unknown) => active && setLoadError(reason instanceof ApiError ? reason.message : 'No se pudo cargar.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const pricedCount = useMemo(
    () => (settings ? Object.values(settings.prices).reduce((sum, row) => sum + Object.keys(row).length, 0) : 0),
    [settings],
  );

  if (loading) return <LoadingState label="Cargando plan canje" />;
  if (loadError || !settings) {
    return (
      <ErrorState
        title="Plan canje no disponible"
        description={loadError ?? 'Configurá primero tu catálogo público.'}
        action={
          <Button render={<Link href="/dashboard/catalog" />} variant="outline">
            Ir al catálogo
          </Button>
        }
      />
    );
  }

  const set = (patch: Partial<TradeInSettings>) => {
    setSettings((current) => (current ? { ...current, ...patch } : current));
    setMessage(null);
  };

  function setPrice(model: string, capacity: string, value: number) {
    if (!settings) return;
    const row = { ...(settings.prices[model] ?? {}) };
    if (value > 0) row[capacity] = value;
    else delete row[capacity];
    const prices = { ...settings.prices };
    if (Object.keys(row).length) prices[model] = row;
    else delete prices[model];
    set({ prices });
  }

  async function handleSave() {
    if (!settings) return;
    if (settings.enabled && pricedCount === 0) {
      setMessage({ ok: false, text: 'Cargá al menos un precio para activar el plan canje.' });
      return;
    }
    setSaving(true);
    try {
      setSettings(await tradeInSettingsService.update(settings));
      setMessage({ ok: true, text: 'Plan canje guardado.' });
    } catch (reason) {
      setMessage({ ok: false, text: reason instanceof ApiError ? reason.message : 'No se pudo guardar.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 p-6 pb-28">
      <div>
        <Link href="/dashboard/catalog" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Catálogo público
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Plan canje online</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Tus clientes describen su iPhone en la tienda y ven al instante cuánto vale. Pueden usarlo como parte de pago de un
          equipo publicado o venderlo. Te llega como pedido para revisar el equipo en el local.
        </p>
        {slug && settings.enabled ? (
          <a href={storePublicUrl(slug, window.location.origin, '/plan-canje')} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline">
            Ver el cotizador en la tienda <ExternalLink className="size-3.5" />
          </a>
        ) : null}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center">
          <label className="flex flex-1 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={settings.enabled}
              onChange={(event) => set({ enabled: event.target.checked })}
            />
            <span>
              <span className="block font-medium">Mostrar el plan canje en la tienda</span>
              <span className="text-sm text-muted-foreground">
                Solo se cotizan los modelos y capacidades con precio ({pricedCount} cargados).
              </span>
            </span>
          </label>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Cotización válida por</span>
            <div className="w-24">
              <NumberField label="Horas de validez" value={settings.validityHours} suffix="h" onChange={(value) => set({ validityHours: Math.min(720, Math.max(1, Math.round(value) || 1)) })} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Precio de compra por modelo (USD)</CardTitle>
          <CardDescription>
            Lo que pagás por un equipo <strong>impecable con batería 95% o más</strong>. Dejá vacío lo que no tomás. Se
            convierte a pesos con tu cotización del dólar del día.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {MODELS.map((model) => (
            <div key={model.slug} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
              <div className="flex w-56 shrink-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={appleModelImage(model)} alt="" className="size-10 object-contain" loading="lazy" />
                <span className="text-sm font-medium">{model.name}</span>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-5">
                {model.capacities.map((capacity) => (
                  <div key={capacity} className="space-y-1">
                    <span className="text-xs text-muted-foreground">{capacity}</span>
                    <NumberField
                      label={`${model.name} ${capacity}`}
                      value={settings.prices[model.name]?.[capacity]}
                      suffix="US$"
                      onChange={(value) => setPrice(model.name, capacity, value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Estado general</CardTitle>
            <CardDescription>% del precio que pagás según cómo está.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {CONDITIONS.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 text-sm">
                <span>{label}</span>
                <div className="w-24">
                  <NumberField label={label} value={settings.conditionPercent[key]} suffix="%" onChange={(value) => set({ conditionPercent: { ...settings.conditionPercent, [key]: Math.min(100, value) } })} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Condición de batería</CardTitle>
            <CardDescription>Se multiplica con el estado general.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {BATTERY.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 text-sm">
                <span>{label}</span>
                <div className="w-24">
                  <NumberField label={label} value={settings.batteryPercent[key]} suffix="%" onChange={(value) => set({ batteryPercent: { ...settings.batteryPercent, [key]: Math.min(100, value) } })} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Fallas y accesorios</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span>
                Si tiene alguna falla, pagás
                <span className="block text-xs text-muted-foreground">0% = no se cotiza online</span>
              </span>
              <div className="w-24">
                <NumberField label="Porcentaje con fallas" value={settings.faultPercent} suffix="%" onChange={(value) => set({ faultPercent: Math.min(100, value) })} />
              </div>
            </div>
            {ACCESSORIES.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <span>Suma por {label.toLowerCase()}</span>
                <div className="w-24">
                  <NumberField label={label} value={settings.accessoryBonusUsd[key]} suffix="US$" onChange={(value) => set({ accessoryBonusUsd: { ...settings.accessoryBonusUsd, [key]: value } })} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Aclaraciones para el cliente</CardTitle>
            <CardDescription>Se muestran antes de enviar (dónde traer el equipo, horarios, requisitos).</CardDescription>
          </CardHeader>
          <CardContent>
            <textarea
              value={settings.notes}
              onChange={(event) => set({ notes: event.target.value })}
              maxLength={1000}
              rows={5}
              placeholder="Ej.: Traé el equipo con carga, sin funda y con Buscar mi iPhone desactivado."
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
            />
          </CardContent>
        </Card>
      </div>

      <p className="text-sm text-muted-foreground">
        Ejemplo: un equipo de US$ 400 en estado “Bueno” ({settings.conditionPercent.BUENO}%) con batería 85–89% (
        {settings.batteryPercent.B85}%) se cotiza en US${' '}
        {Math.floor((400 * settings.conditionPercent.BUENO * settings.batteryPercent.B85) / 10000 / 5) * 5}, más los accesorios.
      </p>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
          {message ? (
            <span className={`flex items-center gap-1.5 text-sm ${message.ok ? 'text-success' : 'text-destructive'}`}>
              {message.ok ? <CheckCircle2 className="size-4" /> : null}
              {message.text}
            </span>
          ) : null}
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Guardar plan canje
          </Button>
        </div>
      </div>
    </div>
  );
}
