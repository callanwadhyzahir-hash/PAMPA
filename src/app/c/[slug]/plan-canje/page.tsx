'use client';

import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Loader2, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { appleModelImage, findAppleColor, findAppleModel } from '@/lib/apple-catalog';
import { formatMoney } from '@/lib/format';
import { StorefrontApiError } from '@/lib/storefront-api';
import {
  storefrontService,
  type StorefrontDevice,
  type TradeInAccessory,
  type TradeInAnswers,
  type TradeInBattery,
  type TradeInCondition,
  type TradeInConfig,
  type TradeInQuote,
} from '@/services/storefront/storefront.service';

import { deviceListingImage, usdReference } from '../_lib/device-card';

type Step = 1 | 2 | 3;
const STEPS: Array<[Step, string]> = [
  [1, 'Tu iPhone'],
  [2, 'Tu nuevo iPhone'],
  [3, 'Tus datos'],
];

interface Draft {
  model: string;
  capacity: string;
  color: string;
  condition: TradeInCondition | null;
  battery: TradeInBattery | null;
  unlocked: boolean | null;
  works: boolean | null;
  accessories: TradeInAccessory[];
}

const EMPTY: Draft = {
  model: '',
  capacity: '',
  color: '',
  condition: null,
  battery: null,
  unlocked: null,
  works: null,
  accessories: [],
};

function completeAnswers(draft: Draft): TradeInAnswers | null {
  if (!draft.model || !draft.capacity || !draft.condition || !draft.battery) return null;
  if (draft.unlocked === null || draft.works === null) return null;
  return {
    model: draft.model,
    capacity: draft.capacity,
    color: draft.color || undefined,
    condition: draft.condition,
    battery: draft.battery,
    unlocked: draft.unlocked,
    works: draft.works,
    accessories: draft.accessories,
  };
}

function Choice({
  selected,
  onClick,
  children,
  className = '',
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-2xl border-2 px-4 py-3 text-left text-sm transition-colors ${
        selected ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-foreground/30'
      } ${className}`}
    >
      {children}
    </button>
  );
}

function Question({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function TradeInFlow() {
  const params = useParams<{ slug: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const sellOnly = search.get('modo') === 'venta';

  const [config, setConfig] = useState<TradeInConfig | null>(null);
  const [devices, setDevices] = useState<StorefrontDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>(1);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [quote, setQuote] = useState<TradeInQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [listingId, setListingId] = useState<string | null>(sellOnly ? null : search.get('equipo'));
  const [contact, setContact] = useState({ name: '', phone: '', email: '', document: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      storefrontService.getTradeIn(params.slug),
      storefrontService.listDevices(params.slug).catch(() => [] as StorefrontDevice[]),
    ])
      .then(([tradeIn, listed]) => {
        if (!active) return;
        setConfig(tradeIn);
        setDevices(listed);
      })
      .catch(() => active && setConfig(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [params.slug]);

  const answers = useMemo(() => completeAnswers(draft), [draft]);

  // Live quote: recomputed server-side whenever the answers change.
  useEffect(() => {
    if (!answers) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setQuoting(true);
      storefrontService
        .quoteTradeIn(params.slug, answers)
        .then((result) => active && setQuote(result))
        .catch((reason: unknown) =>
          active &&
          setQuote({
            accepted: false,
            reason: reason instanceof StorefrontApiError ? reason.message : 'No pudimos cotizar. Probá de nuevo.',
          }),
        )
        .finally(() => active && setQuoting(false));
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [answers, params.slug]);

  const appleModel = findAppleModel(draft.model);
  const selectedModel = config?.models.find((entry) => entry.model === draft.model) ?? null;
  const selectedDevice = devices.find((device) => device.id === listingId) ?? null;
  const tradeValue = answers && quote?.accepted ? Number(quote.valueArs) : null;
  const devicePrice = selectedDevice?.priceArs ? Number(selectedDevice.priceArs) : null;
  const difference = tradeValue !== null && devicePrice !== null ? devicePrice - tradeValue : null;

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  }

  function selectModel(model: string) {
    const capacities = config?.models.find((entry) => entry.model === model)?.capacities ?? [];
    update({
      model,
      capacity: capacities.length === 1 ? capacities[0] : '',
      color: '',
    });
  }

  async function handleSubmit() {
    if (!answers) return;
    if (contact.name.trim().length < 2 || contact.phone.trim().length < 6) {
      setError('Completá tu nombre y un teléfono de contacto.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await storefrontService.submitTradeIn(params.slug, {
        answers,
        listingId: listingId ?? undefined,
        customerName: contact.name.trim(),
        customerPhone: contact.phone.trim(),
        customerEmail: contact.email.trim() || undefined,
        customerDocument: contact.document.replace(/\D/g, '') || undefined,
        notes: contact.notes.trim() || undefined,
      });
      router.push(`/c/${params.slug}/pedido/${result.publicToken}`);
    } catch (reason) {
      setError(reason instanceof StorefrontApiError ? reason.message : 'No pudimos enviar la solicitud. Probá de nuevo.');
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!config?.enabled) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <RefreshCw className="mx-auto size-10 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-semibold">Plan canje no disponible</h1>
        <p className="mt-2 text-muted-foreground">Esta tienda todavía no toma equipos en parte de pago online.</p>
        <Button variant="lime" className="mt-6 rounded-full" render={<Link href={`/c/${params.slug}`} />}>
          Volver a la tienda
        </Button>
      </div>
    );
  }

  const step1Done = Boolean(answers && quote?.accepted && !quoting);
  const summary = (
    <aside className="space-y-4 rounded-3xl border border-border bg-card p-5 lg:sticky lg:top-24">
      <p className="text-sm font-semibold">Tu cotización</p>
      <div className="flex items-center gap-3">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary">
          {appleModel ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={appleModelImage(appleModel, findAppleColor(appleModel, draft.color))}
              alt=""
              className="size-full object-contain"
            />
          ) : (
            <Smartphone className="size-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 text-sm">
          <p className="text-muted-foreground">Entregás</p>
          <p className="truncate font-medium">{draft.model ? `${draft.model} ${draft.capacity}` : '—'}</p>
        </div>
      </div>
      <div className="rounded-2xl bg-secondary/60 p-4">
        <p className="text-xs text-muted-foreground">Valor de tu iPhone</p>
        {quoting ? (
          <Loader2 className="mt-1 size-5 animate-spin" />
        ) : quote?.accepted && answers ? (
          <>
            <p className="text-2xl font-semibold tabular-nums">{formatMoney(quote.valueArs)}</p>
            <p className="text-xs text-muted-foreground">U$S {quote.valueUsd} · válido por {config.validityHours} h</p>
          </>
        ) : quote && !quote.accepted && answers ? (
          <p className="mt-1 text-sm text-destructive">{quote.reason}</p>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Respondé las preguntas para ver el valor.</p>
        )}
      </div>
      {selectedDevice ? (
        <div className="space-y-1 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Elegiste</span>
            <span className="text-right font-medium">{selectedDevice.title}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Precio</span>
            <span className="tabular-nums">{formatMoney(selectedDevice.priceArs)}</span>
          </div>
          {difference !== null ? (
            <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold">
              <span>{difference >= 0 ? 'Diferencia a abonar' : 'Te devolvemos'}</span>
              <span className="tabular-nums">{formatMoney(Math.abs(difference))}</span>
            </div>
          ) : null}
        </div>
      ) : null}
      <p className="flex gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0" />
        Cotización sujeta a revisión del equipo en el local. Si coincide con lo que declaraste, se respeta el valor.
      </p>
    </aside>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      <Link href={`/c/${params.slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Tienda
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        {sellOnly ? 'Vendé tu iPhone' : 'Plan canje'}
      </h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Contanos cómo está tu iPhone y te decimos al instante cuánto vale.{' '}
        {sellOnly ? 'Te lo compramos.' : 'Usalo como parte de pago de tu próximo iPhone.'}
      </p>

      <ol className="mt-6 flex gap-2">
        {STEPS.filter(([value]) => !(sellOnly && value === 2)).map(([value, label], index) => (
          <li
            key={value}
            className={`flex flex-1 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium sm:text-sm ${
              step === value ? 'bg-foreground text-background' : step > value ? 'bg-primary/15' : 'bg-secondary text-muted-foreground'
            }`}
          >
            <span className="flex size-5 items-center justify-center rounded-full bg-background/20">
              {step > value ? <Check className="size-3" /> : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-10">
          {step === 1 ? (
            <>
              <Question title="¿Qué iPhone tenés?">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {config.models.map(({ model }) => {
                    const known = findAppleModel(model);
                    return (
                      <Choice key={model} selected={draft.model === model} onClick={() => selectModel(model)} className="flex flex-col items-center gap-2 text-center">
                        {known ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={appleModelImage(known)} alt="" className="h-20 w-full object-contain" loading="lazy" />
                        ) : (
                          <Smartphone className="h-20 w-8 text-muted-foreground" />
                        )}
                        <span className="font-medium">{model}</span>
                      </Choice>
                    );
                  })}
                </div>
              </Question>

              {selectedModel ? (
                <Question title="Capacidad">
                  <div className="flex flex-wrap gap-2">
                    {selectedModel.capacities.map((capacity) => (
                      <Choice key={capacity} selected={draft.capacity === capacity} onClick={() => update({ capacity })}>
                        {capacity}
                      </Choice>
                    ))}
                  </div>
                </Question>
              ) : null}

              {appleModel?.colors.length ? (
                <Question title="Color" hint="Opcional.">
                  <div className="flex flex-wrap gap-2">
                    {appleModel.colors.map((color) => (
                      <Choice
                        key={color.key}
                        selected={draft.color === color.name}
                        onClick={() => update({ color: draft.color === color.name ? '' : color.name })}
                        className="flex items-center gap-2"
                      >
                        <span className="size-4 rounded-full border border-border" style={{ backgroundColor: color.hex }} />
                        {color.name}
                      </Choice>
                    ))}
                  </div>
                </Question>
              ) : null}

              <Question title="Estado general" hint="Mirá la pantalla y los bordes con buena luz.">
                <div className="grid gap-2 sm:grid-cols-2">
                  {config.conditions.map((option) => (
                    <Choice key={option.value} selected={draft.condition === option.value} onClick={() => update({ condition: option.value })}>
                      <span className="block font-medium">{option.label}</span>
                      <span className="text-muted-foreground">{option.detail}</span>
                    </Choice>
                  ))}
                </div>
              </Question>

              <Question title="Condición de la batería" hint="Ajustes › Batería › Estado y carga de la batería.">
                <div className="flex flex-wrap gap-2">
                  {config.battery.map((option) => (
                    <Choice key={option.value} selected={draft.battery === option.value} onClick={() => update({ battery: option.value })}>
                      {option.label}
                    </Choice>
                  ))}
                </div>
              </Question>

              <Question title="¿Está liberado y sin cuenta de iCloud?" hint="Tenés que desactivar Buscar mi iPhone antes de entregarlo.">
                <div className="flex gap-2">
                  <Choice selected={draft.unlocked === true} onClick={() => update({ unlocked: true })}>Sí</Choice>
                  <Choice selected={draft.unlocked === false} onClick={() => update({ unlocked: false })}>No</Choice>
                </div>
              </Question>

              <Question title="¿Funciona todo correctamente?" hint="Face ID / Touch ID, cámaras, parlantes, botones, señal y carga.">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Choice selected={draft.works === true} onClick={() => update({ works: true })}>
                    <span className="block font-medium">Funciona perfecto</span>
                    <span className="text-muted-foreground">Nunca fue reparado o todo anda bien.</span>
                  </Choice>
                  <Choice selected={draft.works === false} onClick={() => update({ works: false })}>
                    <span className="block font-medium">Tiene alguna falla</span>
                    <span className="text-muted-foreground">
                      {config.acceptsFaulty ? 'Se cotiza con descuento.' : 'Se cotiza en el local.'}
                    </span>
                  </Choice>
                </div>
              </Question>

              <Question title="¿Qué incluís?" hint="Opcional. Suman a la cotización.">
                <div className="flex flex-wrap gap-2">
                  {config.accessories.map((option) => {
                    const selected = draft.accessories.includes(option.value);
                    return (
                      <Choice
                        key={option.value}
                        selected={selected}
                        onClick={() =>
                          update({
                            accessories: selected
                              ? draft.accessories.filter((value) => value !== option.value)
                              : [...draft.accessories, option.value],
                          })
                        }
                        className="flex items-center gap-2"
                      >
                        {selected ? <Check className="size-4" /> : null}
                        {option.label}
                      </Choice>
                    );
                  })}
                </div>
              </Question>

              <Button
                variant="lime"
                size="lg"
                className="h-12 w-full rounded-full sm:w-auto"
                disabled={!step1Done}
                onClick={() => {
                  setStep(sellOnly ? 3 : 2);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Continuar <ArrowRight className="size-4" />
              </Button>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Question title="Elegí tu nuevo iPhone" hint="Tu cotización se descuenta del precio.">
                {devices.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {devices.map((device) => {
                      const image = deviceListingImage(device);
                      return (
                        <Choice key={device.id} selected={listingId === device.id} onClick={() => setListingId(device.id)} className="flex items-center gap-3">
                          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary">
                            {image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={image} alt="" className="size-full object-contain" loading="lazy" />
                            ) : (
                              <Smartphone className="size-6 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium">{device.title}</p>
                            <p className="text-muted-foreground">{device.conditionLabel}</p>
                            <p className="mt-1 font-semibold tabular-nums">
                              {formatMoney(device.priceArs)}{' '}
                              <span className="text-xs font-normal text-muted-foreground">{usdReference(device.priceUsd)}</span>
                            </p>
                          </div>
                        </Choice>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No hay equipos publicados en este momento.</p>
                )}
                <Choice selected={listingId === null} onClick={() => setListingId(null)} className="w-full">
                  <span className="block font-medium">Solo quiero vender mi iPhone</span>
                  <span className="text-muted-foreground">Te pagamos el valor cotizado.</span>
                </Choice>
              </Question>
              <div className="flex gap-2">
                <Button variant="outline" size="lg" className="h-12 rounded-full" onClick={() => setStep(1)}>
                  <ArrowLeft className="size-4" /> Volver
                </Button>
                <Button variant="lime" size="lg" className="h-12 flex-1 rounded-full sm:flex-none" onClick={() => setStep(3)}>
                  Continuar <ArrowRight className="size-4" />
                </Button>
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Question title="Tus datos" hint="Te contactamos para coordinar la revisión del equipo en el local.">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input placeholder="Nombre y apellido *" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} className="h-12" autoComplete="name" />
                  <Input placeholder="Teléfono / WhatsApp *" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} className="h-12" inputMode="tel" autoComplete="tel" />
                  <Input placeholder="Email" type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} className="h-12" autoComplete="email" />
                  <Input placeholder="DNI" value={contact.document} onChange={(e) => setContact({ ...contact, document: e.target.value })} className="h-12" inputMode="numeric" />
                  <textarea
                    placeholder="Comentarios (opcional)"
                    value={contact.notes}
                    onChange={(e) => setContact({ ...contact, notes: e.target.value })}
                    maxLength={1000}
                    rows={3}
                    className="rounded-md border border-input bg-transparent px-3 py-2 text-sm sm:col-span-2"
                  />
                </div>
              </Question>
              {config.notes ? <p className="whitespace-pre-line rounded-2xl bg-secondary/60 p-4 text-sm">{config.notes}</p> : null}
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              <div className="flex gap-2">
                <Button variant="outline" size="lg" className="h-12 rounded-full" onClick={() => setStep(sellOnly ? 1 : 2)} disabled={submitting}>
                  <ArrowLeft className="size-4" /> Volver
                </Button>
                <Button variant="lime" size="lg" className="h-12 flex-1 rounded-full sm:flex-none" onClick={handleSubmit} disabled={submitting || !step1Done}>
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                  {listingId ? 'Reservar con mi canje' : 'Enviar mi iPhone a cotización'}
                </Button>
              </div>
            </>
          ) : null}
        </div>
        {summary}
      </div>
    </div>
  );
}

export default function TradeInPage() {
  return (
    <Suspense fallback={null}>
      <TradeInFlow />
    </Suspense>
  );
}
