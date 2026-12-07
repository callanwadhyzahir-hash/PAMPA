'use client';

import Link from 'next/link';
import { ChevronRight, Smartphone } from 'lucide-react';
import type { ReactNode } from 'react';

import { APPLE_CATEGORIES, appleModelImage, findAppleModel, guessCategory, type AppleCategory } from '@/lib/apple-catalog';
import { formatMoney } from '@/lib/format';
import { buildWhatsAppUrl, normalizeWhatsappDigits } from '@/lib/whatsapp';
import type { StorefrontCatalog, StorefrontDevice } from '@/services/storefront/storefront.service';

import { deviceListingImage } from './device-card';
import { buildPerks } from './perks';

const NEW_CONDITIONS = new Set(['NEW_SEALED', 'NEW_OPEN']);

export function categoryAnchor(category: AppleCategory) {
  return `cat-${category.toLowerCase()}`;
}

/** Devices split by family (iPhone, iPad, Mac…), in Apple's store order. */
export function groupByCategory(devices: StorefrontDevice[]) {
  return APPLE_CATEGORIES.map((entry) => ({
    ...entry,
    devices: devices.filter((device) => guessCategory(device.model) === entry.value),
  })).filter((entry) => entry.devices.length > 0);
}

export function modelAnchor(model: string) {
  return `modelo-${model.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function deviceHref(slug: string, device: StorefrontDevice) {
  return `/c/${slug}/equipo/${encodeURIComponent(device.id)}`;
}

/** One entry per model: image, cheapest price and whether a new unit is listed. */
export function groupByModel(devices: StorefrontDevice[]) {
  const models = new Map<string, { model: string; image: string | null; from: number | null; hasNew: boolean; first: StorefrontDevice }>();
  for (const device of devices) {
    const price = device.priceArs ? Number(device.priceArs) : null;
    const current = models.get(device.model);
    if (!current) {
      const known = findAppleModel(device.model);
      models.set(device.model, {
        model: device.model,
        image: known ? appleModelImage(known) : deviceListingImage(device),
        from: price,
        hasNew: NEW_CONDITIONS.has(device.condition),
        first: device,
      });
      continue;
    }
    if (price !== null && (current.from === null || price < current.from)) current.from = price;
    if (NEW_CONDITIONS.has(device.condition)) current.hasNew = true;
  }
  return [...models.values()];
}

function Shelf({ title, tagline, children }: { title: string; tagline: string; children: ReactNode }) {
  return (
    <section className="pt-12 sm:pt-16">
      <h2 className="px-4 text-2xl font-semibold tracking-tight sm:px-6 sm:text-[28px]">
        {title} <span className="text-muted-foreground">{tagline}</span>
      </h2>
      <div className="apple-scroller -mt-2 flex gap-5 overflow-x-auto px-4 pt-8 pb-10 sm:px-6">{children}</div>
    </section>
  );
}

export const ACCESSORIES_ANCHOR = 'accesorios';

export function AppleStoreHome({
  slug,
  catalog,
  devices,
  hasAccessories = false,
}: {
  slug: string;
  catalog: StorefrontCatalog;
  devices: StorefrontDevice[];
  /** The store also sells regular products (accessories). */
  hasAccessories?: boolean;
}) {
  const whatsapp = normalizeWhatsappDigits(catalog.whatsapp);
  const models = groupByModel(devices);
  const categories = groupByCategory(devices);
  const tiles = [
    ...categories.map((entry) => ({
      key: entry.value,
      label: entry.label,
      href: `#${categoryAnchor(entry.value)}`,
      image: groupByModel(entry.devices)[0]?.image ?? null,
    })),
    ...(hasAccessories
      ? [{ key: 'ACCESSORIES', label: 'Accesorios', href: `#${ACCESSORIES_ANCHOR}`, image: '/apple-accessories/adaptador-20w.webp' }]
      : []),
  ];
  const onlyIphone = categories.length <= 1 && (categories[0]?.value ?? 'IPHONE') === 'IPHONE';
  const latest = [...devices].sort((a, b) => Number(NEW_CONDITIONS.has(b.condition)) - Number(NEW_CONDITIONS.has(a.condition))).slice(0, 12);
  const perks = buildPerks(catalog.checkout);

  return (
    <div>
      <section className="flex flex-col gap-6 px-4 pt-10 sm:px-6 sm:pt-16 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="max-w-[620px] text-[40px] leading-[1.05] font-semibold tracking-tight sm:text-[56px]">
          Tienda.{' '}
          <span className="text-muted-foreground">
            {onlyIphone ? 'La mejor manera de comprar el iPhone que te encanta.' : 'La mejor manera de comprar los productos Apple que te encantan.'}
          </span>
        </h1>
        {whatsapp ? (
          <div className="flex items-center gap-3 text-sm lg:pb-2">
            <span className="flex size-10 items-center justify-center rounded-full bg-secondary">
              <Smartphone className="size-5" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span>
              <span className="block font-semibold">¿Necesitás ayuda para comprar?</span>
              <a
                href={buildWhatsAppUrl(whatsapp, `Hola ${catalog.displayName}, quiero asesoramiento para comprar.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="apple-link"
              >
                Hablá con un especialista ›
              </a>
            </span>
          </div>
        ) : null}
      </section>

      {tiles.length > 1 ? (
        <nav id="productos" aria-label="Categorías" className="apple-scroller flex scroll-mt-16 gap-8 overflow-x-auto px-4 pt-10 pb-4 sm:px-6">
          {tiles.map((entry) => {
            const image = entry.image;
            return (
              <Link
                key={entry.key}
                href={entry.href}
                className="flex w-[110px] shrink-0 flex-col items-center gap-3 text-center text-sm font-semibold"
              >
                <span className="flex h-[78px] items-end">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image} alt="" className="h-[78px] w-auto object-contain" loading="lazy" />
                  ) : (
                    <Smartphone className="size-12 text-muted-foreground" strokeWidth={1} />
                  )}
                </span>
                <span className="leading-tight">{entry.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : models.length ? (
        <nav id="productos" aria-label="Modelos" className="apple-scroller flex scroll-mt-16 gap-8 overflow-x-auto px-4 pt-10 pb-4 sm:px-6">
          {models.map((entry) => (
            <Link
              key={entry.model}
              href={`#${modelAnchor(entry.model)}`}
              className="flex w-[110px] shrink-0 flex-col items-center gap-3 text-center text-sm font-semibold"
            >
              <span className="flex h-[78px] items-end">
                {entry.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={entry.image} alt="" className="h-[78px] w-auto object-contain" loading="lazy" />
                ) : (
                  <Smartphone className="size-12 text-muted-foreground" strokeWidth={1} />
                )}
              </span>
              <span className="leading-tight">{entry.model}</span>
              {entry.hasNew ? <span className="-mt-2 text-xs font-normal text-[#b64400]">Nuevo</span> : null}
            </Link>
          ))}
        </nav>
      ) : null}

      {latest.length ? (
        <Shelf title="Lo último." tagline="Mirá lo que acaba de llegar.">
          {latest.map((device) => {
            const image = deviceListingImage(device);
            const isNew = NEW_CONDITIONS.has(device.condition);
            return (
              <Link
                key={device.id}
                href={deviceHref(slug, device)}
                className="apple-card flex h-[440px] w-[300px] shrink-0 flex-col overflow-hidden sm:h-[500px] sm:w-[400px]"
              >
                <div className="space-y-1.5 p-7 pb-0">
                  <p className={`text-xs font-semibold ${isNew ? 'text-[#b64400]' : 'text-muted-foreground'}`}>
                    {isNew ? 'NUEVO' : device.conditionLabel.toUpperCase()}
                    {device.batteryHealth !== null ? ` · BATERÍA ${device.batteryHealth}%` : ''}
                  </p>
                  <h3 className="text-2xl leading-tight font-semibold tracking-tight sm:text-[28px]">{device.title}</h3>
                  <p className="text-sm">
                    {device.priceArs ? (device.kind === 'GROUP' ? `Desde ${formatMoney(device.priceArs)}` : formatMoney(device.priceArs)) : 'Consultá el precio'}
                  </p>
                </div>
                <div className="flex min-h-0 flex-1 items-end justify-center p-6">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image}
                      alt={device.title}
                      loading="lazy"
                      className={`max-h-full w-auto ${device.photos.length ? 'rounded-xl object-cover' : 'object-contain'}`}
                    />
                  ) : (
                    <Smartphone className="size-24 text-muted-foreground" strokeWidth={1} />
                  )}
                </div>
              </Link>
            );
          })}
        </Shelf>
      ) : null}

      {catalog.tradeInEnabled ? (
        <Shelf title="Plan canje." tagline="Tu iPhone vale más de lo que pensás.">
          <Link href={`/c/${slug}/plan-canje`} className="apple-card flex h-[440px] w-[300px] shrink-0 flex-col justify-between overflow-hidden p-7 text-white sm:h-[500px] sm:w-[400px]" style={{ background: '#1d1d1f' }}>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-white/60">PLAN CANJE</p>
              <h3 className="text-[28px] leading-tight font-semibold tracking-tight">
                Entregá tu iPhone y llevate uno nuevo por menos.
              </h3>
              <p className="text-sm text-white/80">Cotizalo online en un minuto y usalo como parte de pago.</p>
            </div>
            <div className="flex items-end justify-center gap-2">
              {['iPhone 13', 'iPhone 15 Pro', 'iPhone 17 Pro'].map((name, index) => {
                const known = findAppleModel(name);
                return known ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={name} src={appleModelImage(known)} alt="" className={`w-auto object-contain ${index === 1 ? 'h-52' : 'h-40'}`} loading="lazy" />
                ) : null;
              })}
            </div>
          </Link>
          <Link href={`/c/${slug}/plan-canje?modo=venta`} className="apple-card flex h-[440px] w-[300px] shrink-0 flex-col justify-between p-7 sm:h-[500px] sm:w-[400px]">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">VENDÉ TU IPHONE</p>
              <h3 className="text-[28px] leading-tight font-semibold tracking-tight">¿Solo querés venderlo? Te lo compramos.</h3>
              <p className="text-sm text-muted-foreground">Respondé unas preguntas y conocé el valor al instante.</p>
            </div>
            <span className="apple-link flex items-center gap-1 text-sm">
              Cotizar mi iPhone <ChevronRight className="size-4" />
            </span>
          </Link>
        </Shelf>
      ) : null}

      {perks.length ? (
        <Shelf title={`La diferencia de comprar en ${catalog.displayName}.`} tagline="Más razones para elegirnos.">
          {perks.map((perk) => (
            <div key={perk.title} className="apple-card flex h-[220px] w-[300px] shrink-0 flex-col gap-4 p-7 sm:w-[330px]">
              <perk.icon className="size-9 text-primary" strokeWidth={1.5} aria-hidden="true" />
              <p className="text-xl leading-snug font-semibold tracking-tight">
                {perk.title}
                <span className="mt-1 block text-sm font-normal tracking-normal text-muted-foreground">{perk.detail}</span>
              </p>
            </div>
          ))}
        </Shelf>
      ) : null}
    </div>
  );
}
