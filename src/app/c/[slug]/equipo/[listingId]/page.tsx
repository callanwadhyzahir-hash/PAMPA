'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { BatteryMedium, Check, ChevronRight, Minus, Plus, RefreshCw, ShieldCheck, ShoppingBag, Smartphone } from 'lucide-react';

import { ErrorState } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { catalogImageFor } from '@/lib/apple-catalog';
import { formatMoney } from '@/lib/format';
import { storefrontService, type StorefrontDevice } from '@/services/storefront/storefront.service';

import { useCart } from '../../_lib/cart-context';
import { useCatalog } from '../../_lib/catalog-context';
import { usdReference } from '../../_lib/device-card';
import { PurchaseInfo } from '../../_lib/purchase-info';

export default function StorefrontDevicePage() {
  const router = useRouter();
  const params = useParams<{ slug: string; listingId: string }>();
  const listingId = decodeURIComponent(params.listingId);
  const { add } = useCart();
  const { catalog: catalogInfo } = useCatalog();

  const [device, setDevice] = useState<StorefrontDevice | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setNotFound(false);
      storefrontService
        .getDevice(params.slug, listingId)
        .then((result) => active && setDevice(result))
        .catch(() => active && setNotFound(true))
        .finally(() => active && setLoading(false));
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [params.slug, listingId]);

  if (loading) {
    return (
      <div className="grid gap-8 px-4 pt-6 sm:px-6 md:grid-cols-2 md:gap-12 md:pt-10" aria-hidden="true">
        <div className="aspect-[4/5] w-full animate-pulse rounded-2xl bg-secondary" />
        <div className="space-y-4 pt-2">
          <div className="h-8 w-4/5 animate-pulse rounded bg-secondary" />
          <div className="h-7 w-32 animate-pulse rounded bg-secondary" />
          <div className="h-24 w-full animate-pulse rounded-xl bg-secondary" />
        </div>
      </div>
    );
  }

  if (notFound || !device) {
    return (
      <ErrorState
        title="Equipo no disponible"
        description="Puede que ya se haya vendido o no esté publicado."
        action={
          <Button variant="lime" className="rounded-full" onClick={() => router.push(`/c/${params.slug}`)}>
            Volver a la tienda
          </Button>
        }
      />
    );
  }

  const catalogImage = catalogImageFor(device.model, device.color);
  const images = device.photos.length ? device.photos : catalogImage ? [catalogImage] : [];
  const current = images[Math.min(imageIndex, images.length - 1)];
  const isOwnPhoto = device.photos.length > 0;
  const max = device.maxQuantity;
  const specs: Array<[string, string]> = [
    ['Modelo', device.model],
    ...(device.capacity ? [['Capacidad', device.capacity] as [string, string]] : []),
    ...(device.color ? [['Color', device.color] as [string, string]] : []),
    ['Condición', `${device.conditionLabel}${device.grade ? ` · grado ${device.grade}` : ''}`],
    ...(device.batteryHealth !== null ? [['Condición de batería', `${device.batteryHealth}%`] as [string, string]] : []),
  ];

  function handleAdd() {
    if (!device) return false;
    add(
      {
        kind: 'device',
        productId: device.id,
        variantId: null,
        variantLabel: device.conditionLabel,
        name: device.title,
        imageUrl: images[0] ?? null,
        price: device.priceArs,
        maxQuantity: device.maxQuantity,
      },
      quantity,
    );
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
    return true;
  }

  const actions = (
    <div className="flex items-center gap-2 sm:gap-3">
      {max > 1 ? (
        <div className="flex h-12 shrink-0 items-center rounded-full border border-border bg-card">
          <button type="button" className="flex size-11 items-center justify-center rounded-full disabled:opacity-30" onClick={() => setQuantity((v) => Math.max(1, v - 1))} disabled={quantity <= 1} aria-label="Restar">
            <Minus className="size-4" />
          </button>
          <span className="w-6 text-center text-sm font-medium tabular-nums">{quantity}</span>
          <button type="button" className="flex size-11 items-center justify-center rounded-full disabled:opacity-30" onClick={() => setQuantity((v) => Math.min(max, v + 1))} disabled={quantity >= max} aria-label="Sumar">
            <Plus className="size-4" />
          </button>
        </div>
      ) : null}
      <Button type="button" variant={device.priceArs ? 'outline' : 'lime'} className="h-12 flex-1 rounded-full bg-card" onClick={() => handleAdd()}>
        {added ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
        {added ? 'Agregado' : 'Agregar'}
      </Button>
      {device.priceArs ? (
        <Button type="button" variant="lime" className="h-12 flex-1 rounded-full" onClick={() => handleAdd() && router.push(`/c/${params.slug}/checkout`)}>
          Comprar
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="px-4 pt-4 pb-32 sm:px-6 md:pt-8 md:pb-0">
      <nav aria-label="Ruta" className="mb-4 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground md:mb-8">
        <Link href={`/c/${params.slug}`} className="shrink-0 hover:text-foreground">Inicio</Link>
        <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
        <span className="shrink-0">Equipos</span>
        <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate text-foreground">{device.title}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 md:gap-12 lg:gap-16">
        <div className="space-y-3 md:sticky md:top-28 md:self-start">
          <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-6">
            {current ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current} alt={device.title} className={`size-full ${isOwnPhoto ? 'object-cover' : 'object-contain'}`} />
            ) : (
              <Smartphone className="size-16 text-muted-foreground" aria-hidden="true" />
            )}
          </div>
          {images.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto">
              {images.map((src, index) => (
                <button
                  key={src}
                  type="button"
                  aria-label={`Foto ${index + 1}`}
                  aria-pressed={index === imageIndex}
                  onClick={() => setImageIndex(index)}
                  className={`size-16 shrink-0 overflow-hidden rounded-lg border bg-white ${index === imageIndex ? 'border-foreground' : 'border-border'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
          {isOwnPhoto ? <p className="text-xs text-muted-foreground">Fotos reales del equipo.</p> : catalogImage ? <p className="text-xs text-muted-foreground">Imagen ilustrativa del modelo.</p> : null}
        </div>

        <div className="space-y-7">
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">{device.conditionLabel}</p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{device.title}</h1>
            {device.priceArs ? (
              <div className="space-y-0.5">
                <p className="text-2xl font-semibold tracking-tight sm:text-3xl">{formatMoney(device.priceArs)}</p>
                {device.priceUsd ? <p className="text-sm text-muted-foreground">{usdReference(device.priceUsd)} · a la cotización del día</p> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Consultar precio</p>
            )}
            {device.availability ? (
              <p className={`text-sm ${device.availability === 'LOW_STOCK' && device.kind === 'GROUP' ? 'text-warning' : 'text-success'}`}>
                {device.kind === 'UNIT' ? 'Unidad única' : device.availability === 'LOW_STOCK' ? 'Últimas unidades' : 'Disponible'}
              </p>
            ) : null}
            {device.batteryHealth !== null ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <BatteryMedium className="size-4" aria-hidden="true" /> Batería al {device.batteryHealth}%
              </p>
            ) : null}
          </div>

          <div className="hidden md:block">{actions}</div>

          {catalogInfo?.tradeInEnabled ? (
            <Link
              href={`/c/${params.slug}/plan-canje?equipo=${encodeURIComponent(device.id)}`}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 text-sm transition-colors hover:border-foreground/30"
            >
              <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                <span className="font-medium">¿Tenés un iPhone para entregar?</span>{' '}
                <span className="text-muted-foreground">Cotizalo y descontalo del precio.</span>
              </span>
              <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          ) : null}

          <p className="flex items-start gap-2 rounded-2xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            Incluye garantía escrita del vendedor, con el IMEI del equipo.
          </p>

          <PurchaseInfo />

          <div className="space-y-2 border-t border-border pt-6">
            <h2 className="text-sm font-semibold">Características</h2>
            <dl className="divide-y divide-border rounded-2xl border border-border text-sm">
              {specs.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur-md md:hidden">{actions}</div>
    </div>
  );
}
