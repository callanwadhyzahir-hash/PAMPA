'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, CreditCard, ExternalLink, Loader2, Truck } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/api';
import {
  catalogCheckoutService,
  type CheckoutSettings,
  type PaymentSettings,
  type ShippingSettings,
} from '@/services/catalog/catalog.service';

const CARRIER_LABEL: Record<string, string> = {
  andreani: 'Andreani',
  oca: 'OCA',
  correoArgentino: 'Correo Argentino',
};

function errorMessage(reason: unknown, fallback: string) {
  return reason instanceof ApiError ? reason.message : fallback;
}

function toNumber(value: string) {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function CatalogCheckoutSettingsPage() {
  const [settings, setSettings] = useState<CheckoutSettings | null>(null);
  const [payments, setPayments] = useState<PaymentSettings | null>(null);
  const [shipping, setShipping] = useState<ShippingSettings | null>(null);
  const [minOrder, setMinOrder] = useState('');
  const [postalCodes, setPostalCodes] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function hydrate(next: CheckoutSettings) {
    setSettings(next);
    setPayments(next.paymentSettings);
    setShipping(next.shippingSettings);
    setMinOrder(next.minOrderAmount ? String(next.minOrderAmount) : '');
    setPostalCodes(next.shippingSettings.local.postalCodes.join(', '));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      catalogCheckoutService
        .get()
        .then(hydrate)
        .catch((reason) => setLoadError(errorMessage(reason, 'No pudimos cargar la configuración.')))
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function save() {
    if (!payments || !shipping) return;
    setSaving(true);
    setMessage(null);
    try {
      const next = await catalogCheckoutService.update({
        paymentSettings: payments,
        shippingSettings: {
          ...shipping,
          local: {
            ...shipping.local,
            postalCodes: postalCodes
              .split(/[\s,;]+/)
              .map((code) => code.trim())
              .filter(Boolean),
          },
        },
        minOrderAmount: minOrder ? toNumber(minOrder) : null,
      });
      hydrate(next);
      setMessage({ ok: true, text: 'Cambios guardados. Ya se ven en tu catálogo.' });
    } catch (reason) {
      setMessage({ ok: false, text: errorMessage(reason, 'No pudimos guardar los cambios.') });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Cargando cobros y envíos" />;
  if (loadError || !settings || !payments || !shipping) {
    return (
      <ErrorState
        title="Cobros y envíos no disponibles"
        description={loadError ?? 'Configurá primero tu catálogo público.'}
        action={
          <Button render={<Link href="/dashboard/catalog" />} variant="outline">
            Ir al catálogo
          </Button>
        }
      />
    );
  }

  const setPay = (updater: (current: PaymentSettings) => PaymentSettings) =>
    setPayments((current) => (current ? updater(current) : current));
  const setShip = (updater: (current: ShippingSettings) => ShippingSettings) =>
    setShipping((current) => (current ? updater(current) : current));

  return (
    <div className="space-y-6 p-6 pb-28">
      <div>
        <Link href="/dashboard/catalog" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Catálogo público
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Cobros y envíos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Elegí cómo te pagan y cómo entregás. Tus clientes compran y pagan sin salir de tu catálogo.
        </p>
      </div>

      {!settings.encryptionReady ? (
        <Card className="border-warning/50">
          <CardContent className="pt-6 text-sm">
            Los cobros online (Mercado Pago) y la cotización con correos todavía no están habilitados en
            este servidor. Mientras tanto podés cobrar por transferencia o efectivo.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CreditCard className="size-5 text-primary" /> Cobros
          </h2>

          <MercadoPagoCard settings={settings} payments={payments} setPay={setPay} onChange={hydrate} />

          <Card>
            <CardHeader>
              <Toggle
                checked={payments.transfer.enabled}
                onChange={(enabled) => setPay((p) => ({ ...p, transfer: { ...p.transfer, enabled } }))}
                title="Transferencia bancaria"
                description="Mostramos tu alias/CBU al comprador cuando confirma el pedido."
              />
            </CardHeader>
            {payments.transfer.enabled ? (
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <Field label="Alias">
                  <Input value={payments.transfer.alias ?? ''} onChange={(e) => setPay((p) => ({ ...p, transfer: { ...p.transfer, alias: e.target.value } }))} />
                </Field>
                <Field label="CBU / CVU (22 números)">
                  <Input inputMode="numeric" value={payments.transfer.cbu ?? ''} onChange={(e) => setPay((p) => ({ ...p, transfer: { ...p.transfer, cbu: e.target.value } }))} />
                </Field>
                <Field label="Titular">
                  <Input value={payments.transfer.holder ?? ''} onChange={(e) => setPay((p) => ({ ...p, transfer: { ...p.transfer, holder: e.target.value } }))} />
                </Field>
                <Field label="Banco / billetera">
                  <Input value={payments.transfer.bank ?? ''} onChange={(e) => setPay((p) => ({ ...p, transfer: { ...p.transfer, bank: e.target.value } }))} />
                </Field>
                <Field label="Descuento por transferencia (%)">
                  <Input type="number" min={0} max={50} value={payments.transfer.discountPercent} onChange={(e) => setPay((p) => ({ ...p, transfer: { ...p.transfer, discountPercent: toNumber(e.target.value) } }))} />
                </Field>
              </CardContent>
            ) : null}
          </Card>

          <Card>
            <CardHeader>
              <Toggle
                checked={payments.cash.enabled}
                onChange={(enabled) => setPay((p) => ({ ...p, cash: { ...p.cash, enabled } }))}
                title="Efectivo"
                description="El cliente paga al retirar o al recibir el pedido."
              />
            </CardHeader>
            {payments.cash.enabled ? (
              <CardContent>
                <Field label="Descuento por efectivo (%)">
                  <Input type="number" min={0} max={50} value={payments.cash.discountPercent} onChange={(e) => setPay((p) => ({ ...p, cash: { ...p.cash, discountPercent: toNumber(e.target.value) } }))} />
                </Field>
              </CardContent>
            ) : null}
          </Card>

          <Card>
            <CardHeader>
              <Toggle
                checked={payments.toAgree.enabled}
                onChange={(enabled) => setPay((p) => ({ ...p, toAgree: { enabled } }))}
                title="A coordinar"
                description="El cliente envía el pedido y vos coordinás el pago por WhatsApp."
              />
            </CardHeader>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Field label="Compra mínima (opcional, $)">
                <Input type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(e.target.value)} placeholder="Sin mínimo" />
              </Field>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Truck className="size-5 text-primary" /> Envíos
          </h2>

          <Card>
            <CardHeader>
              <Toggle
                checked={shipping.pickup.enabled}
                onChange={(enabled) => setShip((s) => ({ ...s, pickup: { ...s.pickup, enabled } }))}
                title="Retiro en el local"
                description="Sin cargo para el cliente."
              />
            </CardHeader>
            {shipping.pickup.enabled ? (
              <CardContent className="grid gap-3">
                <Field label="Dirección de retiro">
                  <Input value={shipping.pickup.address ?? ''} onChange={(e) => setShip((s) => ({ ...s, pickup: { ...s.pickup, address: e.target.value } }))} placeholder="Av. Corrientes 1234, CABA" />
                </Field>
                <Field label="Horarios / indicaciones">
                  <Input value={shipping.pickup.instructions ?? ''} onChange={(e) => setShip((s) => ({ ...s, pickup: { ...s.pickup, instructions: e.target.value } }))} placeholder="Lun a vie de 9 a 18 hs" />
                </Field>
              </CardContent>
            ) : null}
          </Card>

          <Card>
            <CardHeader>
              <Toggle
                checked={shipping.local.enabled}
                onChange={(enabled) => setShip((s) => ({ ...s, local: { ...s.local, enabled } }))}
                title="Reparto propio (envío local)"
                description="Tarifa fija para tu zona, la entregás vos o tu cadete."
              />
            </CardHeader>
            {shipping.local.enabled ? (
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <Field label="Precio ($)">
                  <Input type="number" min={0} value={shipping.local.price} onChange={(e) => setShip((s) => ({ ...s, local: { ...s.local, price: toNumber(e.target.value) } }))} />
                </Field>
                <Field label="Demora">
                  <Input value={shipping.local.eta ?? ''} onChange={(e) => setShip((s) => ({ ...s, local: { ...s.local, eta: e.target.value } }))} placeholder="24 a 48 hs" />
                </Field>
                <Field label="Zona (texto para el cliente)">
                  <Input value={shipping.local.area ?? ''} onChange={(e) => setShip((s) => ({ ...s, local: { ...s.local, area: e.target.value } }))} placeholder="CABA y zona norte" />
                </Field>
                <Field label="Códigos postales (vacío = todos)">
                  <Input value={postalCodes} onChange={(e) => setPostalCodes(e.target.value)} placeholder="1425, 1636, 1640" />
                </Field>
              </CardContent>
            ) : null}
          </Card>

          <Card>
            <CardHeader>
              <Toggle
                checked={shipping.national.enabled}
                onChange={(enabled) => setShip((s) => ({ ...s, national: { ...s.national, enabled } }))}
                title="Envío a todo el país (tarifa propia)"
                description="Un precio general y, si querés, uno distinto por provincia."
              />
            </CardHeader>
            {shipping.national.enabled ? (
              <CardContent className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Precio general ($)">
                    <Input type="number" min={0} value={shipping.national.defaultPrice} onChange={(e) => setShip((s) => ({ ...s, national: { ...s.national, defaultPrice: toNumber(e.target.value) } }))} />
                  </Field>
                  <Field label="Demora">
                    <Input value={shipping.national.eta ?? ''} onChange={(e) => setShip((s) => ({ ...s, national: { ...s.national, eta: e.target.value } }))} placeholder="3 a 7 días hábiles" />
                  </Field>
                </div>
                <details className="rounded-lg border border-border p-3">
                  <summary className="cursor-pointer text-sm font-medium">Precio por provincia (opcional)</summary>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {Object.entries(settings.provinces)
                      .sort((a, b) => a[1].localeCompare(b[1]))
                      .map(([code, name]) => (
                        <label key={code} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">{name}</span>
                          <Input
                            type="number"
                            min={0}
                            className="h-8 w-28"
                            placeholder={String(shipping.national.defaultPrice)}
                            value={shipping.national.provincePrices[code] ?? ''}
                            onChange={(e) =>
                              setShip((s) => {
                                const provincePrices = { ...s.national.provincePrices };
                                if (e.target.value === '') delete provincePrices[code];
                                else provincePrices[code] = toNumber(e.target.value);
                                return { ...s, national: { ...s.national, provincePrices } };
                              })
                            }
                          />
                        </label>
                      ))}
                  </div>
                </details>
              </CardContent>
            ) : null}
          </Card>

          <EnviaCard settings={settings} shipping={shipping} setShip={setShip} onChange={hydrate} />

          <Card>
            <CardContent className="pt-6">
              <Field label="Envío gratis desde ($, opcional)">
                <Input
                  type="number"
                  min={0}
                  value={shipping.freeShippingFrom ?? ''}
                  onChange={(e) => setShip((s) => ({ ...s, freeShippingFrom: e.target.value ? toNumber(e.target.value) : null }))}
                  placeholder="Sin envío gratis"
                />
              </Field>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
          {message ? (
            <p className={`text-sm ${message.ok ? 'text-success' : 'text-destructive'}`}>{message.text}</p>
          ) : null}
          <Button type="button" variant="lime" onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Guardar cambios
          </Button>
        </div>
      </div>
    </div>
  );
}

function MercadoPagoCard({
  settings,
  payments,
  setPay,
  onChange,
}: {
  settings: CheckoutSettings;
  payments: PaymentSettings;
  setPay: (updater: (current: PaymentSettings) => PaymentSettings) => void;
  onChange: (next: CheckoutSettings) => void;
}) {
  const [token, setToken] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      onChange(await catalogCheckoutService.connectMercadoPago(token.trim(), publicKey.trim()));
      setToken('');
      setPublicKey('');
    } catch (reason) {
      setError(errorMessage(reason, 'No pudimos conectar Mercado Pago.'));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      onChange(await catalogCheckoutService.disconnectMercadoPago());
    } catch (reason) {
      setError(errorMessage(reason, 'No pudimos desconectar Mercado Pago.'));
    } finally {
      setBusy(false);
    }
  }

  const mp = settings.mercadopago;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              Mercado Pago
              {mp.connected ? <Badge variant="success">Conectado</Badge> : <Badge variant="neutral">Sin conectar</Badge>}
            </CardTitle>
            <CardDescription>
              Tarjetas de crédito y débito, cuotas, dinero en cuenta, Rapipago y Pago Fácil. El dinero
              entra directo a tu cuenta de Mercado Pago.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {mp.connected ? (
          <>
            <p className="flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="size-4 text-success" /> Cuenta {mp.userId}
            </p>
            <Toggle
              checked={payments.mercadopago.enabled}
              onChange={(enabled) => setPay((p) => ({ ...p, mercadopago: { ...p.mercadopago, enabled } }))}
              title="Mostrar Mercado Pago en el checkout"
            />
            <Field label="Cuotas máximas">
              <select
                value={payments.mercadopago.maxInstallments}
                onChange={(e) => setPay((p) => ({ ...p, mercadopago: { ...p.mercadopago, maxInstallments: Number(e.target.value) } }))}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                {[1, 3, 6, 9, 12, 18, 24].map((value) => (
                  <option key={value} value={value}>
                    {value === 1 ? 'Sin cuotas' : `Hasta ${value} cuotas`}
                  </option>
                ))}
              </select>
            </Field>
            {mp.webhookUrl ? (
              <p className="break-all text-xs text-muted-foreground">
                Notificaciones automáticas configuradas: {mp.webhookUrl}
              </p>
            ) : null}
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void disconnect()}>
              Desconectar
            </Button>
          </>
        ) : (
          <>
            <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
              <li>
                Entrá a{' '}
                <a href="https://www.mercadopago.com.ar/developers/panel/app" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">
                  Mercado Pago Developers <ExternalLink className="size-3" />
                </a>{' '}
                y creá una aplicación (tipo &quot;Pagos online&quot;, Checkout Pro).
              </li>
              <li>En &quot;Credenciales de producción&quot; copiá el Access Token (empieza con APP_USR-).</li>
              <li>Pegalo acá. Lo guardamos cifrado y solo se usa para generar tus cobros.</li>
            </ol>
            <Field label="Access Token">
              <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="APP_USR-..." />
            </Field>
            <Field label="Public Key (opcional)">
              <Input autoComplete="off" value={publicKey} onChange={(e) => setPublicKey(e.target.value)} placeholder="APP_USR-..." />
            </Field>
            <Button type="button" variant="lime" disabled={busy || token.length < 20 || !settings.encryptionReady} onClick={() => void connect()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Conectar Mercado Pago
            </Button>
          </>
        )}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

function EnviaCard({
  settings,
  shipping,
  setShip,
  onChange,
}: {
  settings: CheckoutSettings;
  shipping: ShippingSettings;
  setShip: (updater: (current: ShippingSettings) => ShippingSettings) => void;
  onChange: (next: CheckoutSettings) => void;
}) {
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const envia = shipping.envia;
  const setEnvia = (patch: Partial<ShippingSettings['envia']>) =>
    setShip((s) => ({ ...s, envia: { ...s.envia, ...patch } }));
  const setOrigin = (patch: Partial<ShippingSettings['envia']['origin']>) =>
    setShip((s) => ({ ...s, envia: { ...s.envia, origin: { ...s.envia.origin, ...patch } } }));

  async function run(action: () => Promise<CheckoutSettings>) {
    setBusy(true);
    setError(null);
    try {
      onChange(await action());
      setApiKey('');
    } catch (reason) {
      setError(errorMessage(reason, 'No pudimos completar la operación.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Andreani, OCA y Correo Argentino
          {settings.envia.connected ? <Badge variant="success">Conectado</Badge> : <Badge variant="neutral">Opcional</Badge>}
        </CardTitle>
        <CardDescription>
          Cotización automática en el checkout y etiquetas de envío con tu cuenta de Envia.com. Si una
          cotización falla, se usa tu tarifa propia.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!settings.envia.connected ? (
          <>
            <p className="text-xs text-muted-foreground">
              Creá tu cuenta en{' '}
              <a href="https://envia.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                envia.com
              </a>
              , cargá saldo y copiá tu API key desde Desarrolladores → API Keys.
            </p>
            <Field label="API key de Envia">
              <Input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
            </Field>
            <Button type="button" variant="outline" disabled={busy || apiKey.length < 20 || !settings.encryptionReady} onClick={() => void run(() => catalogCheckoutService.connectEnvia(apiKey.trim()))}>
              Conectar Envia
            </Button>
          </>
        ) : (
          <>
            <Toggle checked={envia.enabled} onChange={(enabled) => setEnvia({ enabled })} title="Cotizar con correos en el checkout" />
            <Toggle checked={envia.sandbox} onChange={(sandbox) => setEnvia({ sandbox })} title="Modo pruebas (sandbox)" />
            <div className="flex flex-wrap gap-3 text-sm">
              {settings.carriers.map((carrier) => (
                <label key={carrier} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={envia.carriers.includes(carrier)}
                    onChange={(e) =>
                      setEnvia({
                        carriers: e.target.checked
                          ? [...envia.carriers, carrier]
                          : envia.carriers.filter((c) => c !== carrier),
                      })
                    }
                  />
                  {CARRIER_LABEL[carrier] ?? carrier}
                </label>
              ))}
            </div>
            <p className="pt-1 text-xs font-medium">Dirección de despacho</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Remitente">
                <Input value={envia.origin.name ?? ''} onChange={(e) => setOrigin({ name: e.target.value })} />
              </Field>
              <Field label="Teléfono">
                <Input value={envia.origin.phone ?? ''} onChange={(e) => setOrigin({ phone: e.target.value })} />
              </Field>
              <Field label="Calle">
                <Input value={envia.origin.street ?? ''} onChange={(e) => setOrigin({ street: e.target.value })} />
              </Field>
              <Field label="Número">
                <Input value={envia.origin.number ?? ''} onChange={(e) => setOrigin({ number: e.target.value })} />
              </Field>
              <Field label="Localidad">
                <Input value={envia.origin.city ?? ''} onChange={(e) => setOrigin({ city: e.target.value })} />
              </Field>
              <Field label="Provincia">
                <select
                  value={envia.origin.province ?? ''}
                  onChange={(e) => setOrigin({ province: e.target.value || null })}
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                >
                  <option value="">Elegí…</option>
                  {Object.entries(settings.provinces)
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Código postal">
                <Input value={envia.origin.postalCode ?? ''} onChange={(e) => setOrigin({ postalCode: e.target.value })} />
              </Field>
              <Field label="Peso por unidad (kg)">
                <Input type="number" step="0.1" min={0.05} value={envia.itemWeightKg} onChange={(e) => setEnvia({ itemWeightKg: toNumber(e.target.value) })} />
              </Field>
            </div>
            <p className="text-xs font-medium">Caja estándar (cm)</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Largo">
                <Input type="number" min={1} value={envia.packageLengthCm} onChange={(e) => setEnvia({ packageLengthCm: toNumber(e.target.value) })} />
              </Field>
              <Field label="Ancho">
                <Input type="number" min={1} value={envia.packageWidthCm} onChange={(e) => setEnvia({ packageWidthCm: toNumber(e.target.value) })} />
              </Field>
              <Field label="Alto">
                <Input type="number" min={1} value={envia.packageHeightCm} onChange={(e) => setEnvia({ packageHeightCm: toNumber(e.target.value) })} />
              </Field>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(() => catalogCheckoutService.disconnectEnvia())}>
              Desconectar Envia
            </Button>
          </>
        )}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

function Toggle({
  checked,
  onChange,
  title,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">{title}</span>
        {description ? <span className="block text-xs text-muted-foreground">{description}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-5 w-9 rounded-full bg-secondary transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
        <span className="absolute left-0.5 top-0.5 size-4 rounded-full bg-background shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
