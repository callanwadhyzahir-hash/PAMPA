'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Banknote, CreditCard, Handshake, Landmark, Loader2, Lock, MapPin, Store, Truck } from 'lucide-react';

import { LoadingState, ProductImage } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/format';
import { StorefrontApiError } from '@/lib/storefront-api';
import {
  AR_PROVINCES,
  PAYMENT_METHOD_LABEL,
  storefrontService,
  type PaymentMethod,
  type ShippingOption,
} from '@/services/storefront/storefront.service';

import { useCart } from '../_lib/cart-context';
import { useCatalog } from '../_lib/catalog-context';

const BUYER_KEY = 'pampa-catalog-buyer';

interface BuyerData {
  name: string;
  phone: string;
  email: string;
  document: string;
  street: string;
  number: string;
  floor: string;
  city: string;
  province: string;
  postalCode: string;
}

const EMPTY_BUYER: BuyerData = {
  name: '',
  phone: '',
  email: '',
  document: '',
  street: '',
  number: '',
  floor: '',
  city: '',
  province: '',
  postalCode: '',
};

const PAYMENT_ICON: Record<PaymentMethod, typeof CreditCard> = {
  MERCADOPAGO: CreditCard,
  TRANSFER: Landmark,
  CASH: Banknote,
  TO_AGREE: Handshake,
};

const PAYMENT_HINT: Record<PaymentMethod, string> = {
  MERCADOPAGO: 'Tarjeta de crédito o débito, dinero en cuenta, Rapipago o Pago Fácil.',
  TRANSFER: 'Te mostramos el alias/CBU al confirmar el pedido.',
  CASH: 'Pagás al retirar o al recibir tu pedido.',
  TO_AGREE: 'El comercio te contacta para coordinar el pago.',
};

export default function StorefrontCheckoutPage() {
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { catalog, loading: catalogLoading } = useCatalog();
  const { items, clear, removeMany } = useCart();

  const [buyer, setBuyer] = useState<BuyerData>(EMPTY_BUYER);
  const [notes, setNotes] = useState('');
  const [deliveryKind, setDeliveryKind] = useState<'pickup' | 'ship'>('pickup');
  const [options, setOptions] = useState<ShippingOption[]>([]);
  const [optionId, setOptionId] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkout = catalog?.checkout;
  const canPickup = Boolean(checkout?.delivery.pickup);
  const canShip = Boolean(checkout?.delivery.nationwide || checkout?.delivery.localDelivery);

  // Restore the buyer's details from a previous purchase (this device only).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(BUYER_KEY);
        if (raw) setBuyer({ ...EMPTY_BUYER, ...(JSON.parse(raw) as Partial<BuyerData>) });
      } catch {
        // ignore
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Sensible defaults once the catalog config is known.
  useEffect(() => {
    if (!checkout) return;
    const timer = window.setTimeout(() => {
      setDeliveryKind((current) => (current === 'pickup' && !canPickup && canShip ? 'ship' : current));
      setPaymentMethod((current) => current ?? checkout.paymentMethods[0]?.method ?? null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [checkout, canPickup, canShip]);

  const cartItems = useMemo(
    () =>
      items
        .filter((item) => item.kind !== 'device')
        .map((item) => ({
          productId: item.productId,
          variantId: item.variantId ?? undefined,
          quantity: item.quantity,
        })),
    [items],
  );
  const cartDevices = useMemo(
    () =>
      items
        .filter((item) => item.kind === 'device')
        .map((item) => ({ listingId: item.productId, quantity: item.quantity })),
    [items],
  );

  // Live shipping quote when the destination is complete enough.
  const postalReady = /\d{4}/.test(buyer.postalCode) && buyer.province !== '';
  useEffect(() => {
    if (deliveryKind !== 'ship' || !postalReady || items.length === 0) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setQuoting(true);
      setQuoteError(null);
      storefrontService
        .quoteShipping(slug, {
          postalCode: buyer.postalCode,
          province: buyer.province,
          city: buyer.city || undefined,
          items: cartItems,
          devices: cartDevices,
        })
        .then((result) => {
          if (!active) return;
          const shipping = result.options.filter((option) => option.method !== 'PICKUP');
          setOptions(shipping);
          setOptionId((current) =>
            shipping.some((option) => option.id === current) ? current : (shipping[0]?.id ?? null),
          );
          if (shipping.length === 0) {
            setQuoteError('No hay envíos disponibles para ese código postal. Probá con retiro en el local.');
          }
        })
        .catch((reason) => {
          if (!active) return;
          setOptions([]);
          setOptionId(null);
          setQuoteError(reason instanceof StorefrontApiError ? reason.message : 'No pudimos calcular el envío.');
        })
        .finally(() => {
          if (active) setQuoting(false);
        });
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [slug, deliveryKind, postalReady, buyer.postalCode, buyer.province, buyer.city, cartItems, cartDevices, items.length]);

  const subtotal = items.reduce((sum, item) => sum + (item.price ? Number(item.price) * item.quantity : 0), 0);
  const hasPrices = items.every((item) => item.price !== null);
  const selectedOption =
    deliveryKind === 'pickup' ? null : (options.find((option) => option.id === optionId) ?? null);
  const shippingCost = selectedOption?.price ?? 0;
  const discountPercent =
    checkout?.paymentMethods.find((method) => method.method === paymentMethod)?.discountPercent ?? 0;
  const discount = Math.round(subtotal * discountPercent) / 100;
  const total = subtotal - discount + shippingCost;

  function update<K extends keyof BuyerData>(key: K, value: BuyerData[K]) {
    setBuyer((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !paymentMethod) return;
    if (deliveryKind === 'ship' && !selectedOption) {
      setError('Elegí una opción de envío.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      window.localStorage.setItem(BUYER_KEY, JSON.stringify(buyer));
    } catch {
      // ignore
    }
    try {
      const order = await storefrontService.submitOrder(slug, {
        customerName: buyer.name,
        customerPhone: buyer.phone,
        customerEmail: buyer.email || undefined,
        customerDocument: buyer.document.replace(/\D/g, '') || undefined,
        notes: notes || undefined,
        paymentMethod,
        delivery:
          deliveryKind === 'pickup'
            ? { optionId: 'pickup' }
            : {
                optionId: selectedOption!.id,
                address: {
                  street: buyer.street,
                  number: buyer.number,
                  floor: buyer.floor || undefined,
                  city: buyer.city,
                  province: buyer.province,
                  postalCode: buyer.postalCode,
                },
              },
        items: cartItems,
        devices: cartDevices,
      });
      clear();
      if (order.paymentUrl) {
        window.location.assign(order.paymentUrl);
        return;
      }
      router.push(`/c/${slug}/pedido/${order.publicToken}?nuevo=1`);
    } catch (reason) {
      if (reason instanceof StorefrontApiError) {
        const unavailable = [...(reason.unavailableProductIds ?? []), ...(reason.unavailableDeviceListingIds ?? [])];
        if (unavailable.length) removeMany(unavailable);
        setError(reason.message);
      } else {
        setError('No pudimos enviar tu pedido. Probá de nuevo.');
      }
      setSubmitting(false);
    }
  }

  if (catalogLoading) return <LoadingState label="Preparando tu compra" />;

  if (items.length === 0 && !submitting) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 pt-16 text-center">
        <p className="text-sm text-muted-foreground">Tu carrito está vacío.</p>
        <Button type="button" onClick={() => router.push(`/c/${slug}`)}>
          Ver catálogo
        </Button>
      </div>
    );
  }

  const isOnline = paymentMethod === 'MERCADOPAGO';

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 px-4 pt-4 pb-28 md:grid-cols-[minmax(0,1fr)_340px] md:pb-0">
      <div className="space-y-5">
        <Link href={`/c/${slug}/carrito`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Volver al carrito
        </Link>
        <h1 className="text-3xl font-semibold sm:text-4xl">Finalizar compra</h1>

        <Section step={1} title="Tus datos">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre y apellido">
              <Input required minLength={2} autoComplete="name" value={buyer.name} onChange={(e) => update('name', e.target.value)} />
            </Field>
            <Field label="Teléfono (WhatsApp)">
              <Input required minLength={6} type="tel" autoComplete="tel" placeholder="11 1234-5678" value={buyer.phone} onChange={(e) => update('phone', e.target.value)} />
            </Field>
            <Field label="Email">
              <Input required={isOnline} type="email" autoComplete="email" placeholder={isOnline ? '' : 'Opcional'} value={buyer.email} onChange={(e) => update('email', e.target.value)} />
            </Field>
            <Field label="DNI / CUIT (opcional)">
              <Input inputMode="numeric" value={buyer.document} onChange={(e) => update('document', e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section step={2} title="Entrega">
          <div className="grid gap-2 sm:grid-cols-2">
            {canPickup ? (
              <Choice
                selected={deliveryKind === 'pickup'}
                onSelect={() => setDeliveryKind('pickup')}
                icon={Store}
                title="Retiro en el local"
                subtitle={checkout?.delivery.pickup?.address ?? 'Sin cargo'}
                right="Gratis"
              />
            ) : null}
            {canShip ? (
              <Choice
                selected={deliveryKind === 'ship'}
                onSelect={() => setDeliveryKind('ship')}
                icon={Truck}
                title="Envío a domicilio"
                subtitle={checkout?.delivery.nationwide ? 'A todo el país' : (checkout?.delivery.localDelivery?.area ?? 'En la zona')}
              />
            ) : null}
          </div>

          {deliveryKind === 'pickup' && checkout?.delivery.pickup?.instructions ? (
            <p className="rounded-lg bg-secondary/60 p-3 text-xs text-muted-foreground">{checkout.delivery.pickup.instructions}</p>
          ) : null}

          {deliveryKind === 'ship' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Provincia">
                  <select
                    required
                    value={buyer.province}
                    onChange={(e) => update('province', e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  >
                    <option value="">Elegí…</option>
                    {Object.entries(AR_PROVINCES)
                      .sort((a, b) => a[1].localeCompare(b[1]))
                      .map(([code, name]) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Código postal">
                  <Input required inputMode="numeric" autoComplete="postal-code" placeholder="1425" value={buyer.postalCode} onChange={(e) => update('postalCode', e.target.value)} />
                </Field>
                <Field label="Localidad">
                  <Input required autoComplete="address-level2" value={buyer.city} onChange={(e) => update('city', e.target.value)} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_100px_120px]">
                <Field label="Calle">
                  <Input required autoComplete="address-line1" value={buyer.street} onChange={(e) => update('street', e.target.value)} />
                </Field>
                <Field label="Número">
                  <Input required value={buyer.number} onChange={(e) => update('number', e.target.value)} />
                </Field>
                <Field label="Piso / Depto">
                  <Input value={buyer.floor} placeholder="Opcional" onChange={(e) => update('floor', e.target.value)} />
                </Field>
              </div>

              <div className="space-y-2">
                {!postalReady ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="size-3.5" /> Completá provincia y código postal para ver las opciones de envío.
                  </p>
                ) : quoting ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> Calculando envío…
                  </p>
                ) : quoteError ? (
                  <p className="text-xs text-destructive">{quoteError}</p>
                ) : (
                  options.map((option) => (
                    <Choice
                      key={option.id}
                      selected={option.id === optionId}
                      onSelect={() => setOptionId(option.id)}
                      icon={Truck}
                      title={option.label}
                      subtitle={[option.eta, option.description].filter(Boolean).join(' · ') || null}
                      right={
                        option.price === 0 ? (
                          <span className="text-success">
                            {option.originalPrice > 0 ? (
                              <span className="mr-1 text-muted-foreground line-through">{formatMoney(option.originalPrice)}</span>
                            ) : null}
                            Gratis
                          </span>
                        ) : (
                          formatMoney(option.price)
                        )
                      }
                    />
                  ))
                )}
              </div>
            </div>
          ) : null}
        </Section>

        <Section step={3} title="Pago">
          <div className="space-y-2">
            {checkout?.paymentMethods.map((method) => (
              <Choice
                key={method.method}
                selected={paymentMethod === method.method}
                onSelect={() => setPaymentMethod(method.method)}
                icon={PAYMENT_ICON[method.method]}
                title={
                  method.method === 'MERCADOPAGO' && method.maxInstallments && method.maxInstallments > 1
                    ? `Mercado Pago · hasta ${method.maxInstallments} cuotas`
                    : PAYMENT_METHOD_LABEL[method.method]
                }
                subtitle={PAYMENT_HINT[method.method]}
                right={
                  method.discountPercent > 0 ? (
                    <span className="rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">
                      {method.discountPercent}% OFF
                    </span>
                  ) : null
                }
              />
            ))}
          </div>
          <Field label="Notas para el comercio (opcional)">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Horario de entrega, color preferido, etc." />
          </Field>
        </Section>
      </div>

      <aside className="h-fit space-y-3 rounded-2xl bg-secondary p-5 md:sticky md:top-24">
        <h2 className="text-sm font-semibold">Resumen</h2>
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {items.map((item) => (
            <div key={`${item.productId}:${item.variantId ?? ''}`} className="flex items-center gap-2 text-sm">
              <ProductImage src={item.imageUrl} alt={item.name} size="sm" />
              <span className="min-w-0 flex-1 truncate">
                {item.quantity} × {item.name}
                {item.variantLabel ? ` (${item.variantLabel})` : ''}
              </span>
              {item.price ? <span className="shrink-0">{formatMoney(Number(item.price) * item.quantity)}</span> : null}
            </div>
          ))}
        </div>
        {hasPrices ? (
          <div className="space-y-1 border-t border-border pt-3 text-sm">
            <Row label="Productos" value={formatMoney(subtotal)} />
            {discount > 0 ? <Row label={`Descuento (${discountPercent}%)`} value={`− ${formatMoney(discount)}`} className="text-success" /> : null}
            <Row
              label="Envío"
              value={
                deliveryKind === 'pickup'
                  ? 'Gratis'
                  : selectedOption
                    ? selectedOption.price === 0
                      ? 'Gratis'
                      : formatMoney(selectedOption.price)
                    : '—'
              }
            />
            <Row label="Total" value={formatMoney(total)} className="pt-1 text-base font-semibold" />
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" variant="lime" className="hidden h-11 w-full md:inline-flex" disabled={submitting || !paymentMethod}>
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Procesando…
            </>
          ) : isOnline ? (
            <>
              <Lock className="size-4" /> Pagar {hasPrices ? formatMoney(total) : ''}
            </>
          ) : (
            'Confirmar pedido'
          )}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          {isOnline
            ? 'Vas a pagar en el sitio seguro de Mercado Pago. PAMPA no ve ni guarda los datos de tu tarjeta.'
            : 'Al confirmar, el comercio recibe tu pedido y te contacta.'}
        </p>
        <p className="text-center text-[11px] leading-4 text-muted-foreground">
          La venta la realiza el comercio, que es responsable de los productos, precios y envíos. PAMPA solo
          provee la plataforma. Tus datos se comparten con el comercio para gestionar el pedido.{' '}
          <Link href="/privacidad" target="_blank" className="underline underline-offset-2">
            Privacidad
          </Link>
          {' · '}
          <Link href="/terminos" target="_blank" className="underline underline-offset-2">
            Términos
          </Link>
        </p>
      </aside>

      {/* Phones: total + confirm pinned to the bottom, inside the form. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur-md md:hidden">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <div className="flex items-center gap-3">
        {hasPrices ? (
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">Total</p>
            <p className="truncate text-base font-semibold">{formatMoney(total)}</p>
          </div>
        ) : null}
        <Button type="submit" variant="lime" className="h-12 flex-1 rounded-full" disabled={submitting || !paymentMethod}>
          {submitting ? <Loader2 className="size-4 animate-spin" /> : isOnline ? <Lock className="size-4" /> : null}
          {submitting ? 'Procesando…' : isOnline ? 'Pagar' : 'Confirmar pedido'}
        </Button>
        </div>
      </div>
    </form>
  );
}

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">{step}</span>
        {title}
      </h2>
      {children}
    </section>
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

function Row({ label, value, className = '' }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className={`flex justify-between ${className}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Choice({
  selected,
  onSelect,
  icon: Icon,
  title,
  subtitle,
  right,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: typeof Truck;
  title: string;
  subtitle?: string | null;
  right?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
        selected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-secondary/50'
      }`}
    >
      <Icon className={`size-5 shrink-0 ${selected ? 'text-primary' : 'text-muted-foreground'}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {subtitle ? <span className="block text-xs text-muted-foreground">{subtitle}</span> : null}
      </span>
      {right ? <span className="shrink-0 text-sm font-medium">{right}</span> : null}
    </button>
  );
}
