'use client';

import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, RefreshCw, Smartphone } from 'lucide-react';

import { APPLE_CATEGORIES, appleModelImage, findAppleModel, guessCategory, type AppleCategory } from '@/lib/apple-catalog';
import { formatMoney } from '@/lib/format';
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

const HERO_BG: Record<AppleCategory, string> = {
  IPHONE: 'from-[#f5f5f7] to-[#e8e8ed]',
  IPAD: 'from-[#eef3fb] to-[#dfe8f6]',
  MAC: 'from-[#f3f1ee] to-[#e6e2dc]',
  WATCH: 'from-[#f7f0ec] to-[#ece2db]',
  AIRPODS: 'from-[#f2f6f4] to-[#e1ebe6]',
};

function priceLabel(device: StorefrontDevice) {
  if (!device.priceArs) return 'Consultá el precio';
  return device.kind === 'GROUP' ? `Desde ${formatMoney(device.priceArs)}` : formatMoney(device.priceArs);
}

function CatalogImage({ src, alt, className = '' }: { src: string | null; alt: string; className?: string }) {
  if (!src) return <Smartphone className="size-24 text-muted-foreground" strokeWidth={1} aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} loading="lazy" />;
}

/** Swipe distance (fraction of the banner width) that changes the slide. */
const SWIPE_THRESHOLD = 0.18;

/** Auto-rotating full-width banner: featured devices + plan canje. Swipeable on touch screens. */
function HeroCarousel({ slides }: { slides: ReactNode[] }) {
  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const touch = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; width: number } | null>(null);
  const swiped = useRef(false);
  const count = slides.length;
  const current = count ? index % count : 0;

  // Restarts after every change (auto or manual) and pauses while the finger is down.
  useEffect(() => {
    if (count < 2 || dragging) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % count), 6000);
    return () => window.clearTimeout(timer);
  }, [count, current, dragging]);

  if (!count) return null;

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (count < 2) return;
    const point = event.touches[0];
    touch.current = { x: point.clientX, y: point.clientY, axis: null, width: event.currentTarget.offsetWidth || 1 };
    swiped.current = false;
    setDragging(true);
  }

  function onTouchMove(event: TouchEvent<HTMLDivElement>) {
    const start = touch.current;
    if (!start) return;
    const point = event.touches[0];
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (!start.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (start.axis === 'x') {
      swiped.current = true;
      setDragX(dx);
    }
  }

  function onTouchEnd() {
    const start = touch.current;
    touch.current = null;
    setDragging(false);
    if (start?.axis === 'x' && Math.abs(dragX) > start.width * SWIPE_THRESHOLD) {
      setIndex((current + (dragX < 0 ? 1 : -1) + count) % count);
    }
    setDragX(0);
  }

  return (
    <section className="relative px-4 pt-4 sm:px-6 sm:pt-6" aria-roledescription="carrusel">
      <div
        className="relative touch-pan-y overflow-hidden rounded-[28px]"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onClickCapture={(event) => {
          // The tap that ends a swipe must not open the slide's link.
          if (swiped.current) {
            event.preventDefault();
            event.stopPropagation();
            swiped.current = false;
          }
        }}
      >
        <div
          className={`flex ${dragging ? '' : 'transition-transform duration-500 ease-out'}`}
          style={{ transform: `translateX(calc(-${current * 100}% + ${dragX}px))` }}
        >
          {slides.map((slide, i) => (
            <div key={i} className="w-full shrink-0 overflow-hidden select-none" aria-hidden={i !== current} draggable={false}>
              {slide}
            </div>
          ))}
        </div>
        {count > 1 ? (
          <>
            <button
              type="button"
              aria-label="Anterior"
              onClick={() => setIndex((current - 1 + count) % count)}
              className="absolute top-1/2 left-3 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow backdrop-blur sm:flex"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Siguiente"
              onClick={() => setIndex((current + 1) % count)}
              className="absolute top-1/2 right-3 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow backdrop-blur sm:flex"
            >
              <ChevronRight className="size-5" />
            </button>
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Ir a la imagen ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={`h-2 rounded-full transition-all ${i === current ? 'w-6 bg-foreground' : 'w-2 bg-foreground/25'}`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

function DeviceSlide({ slug, device }: { slug: string; device: StorefrontDevice }) {
  const isNew = NEW_CONDITIONS.has(device.condition);
  return (
    <Link
      href={deviceHref(slug, device)}
      className={`grid min-h-[420px] items-center gap-4 bg-gradient-to-br px-6 py-10 sm:min-h-[480px] sm:grid-cols-2 sm:px-14 ${HERO_BG[guessCategory(device.model)]}`}
    >
      <div className="order-2 space-y-3 text-center sm:order-1 sm:text-left">
        <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${isNew ? 'bg-[#b64400] text-white' : 'bg-white text-foreground'}`}>
          {isNew ? 'Nuevo' : device.conditionLabel}
        </span>
        <h2 className="text-4xl font-semibold tracking-tight sm:text-6xl">{device.model}</h2>
        <p className="text-lg text-muted-foreground">{priceLabel(device)}</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground">
          Comprar <ArrowRight className="size-4" />
        </span>
      </div>
      <div className="order-1 flex h-56 items-center justify-center sm:order-2 sm:h-[400px]">
        <CatalogImage src={deviceListingImage(device)} alt={device.title} className="max-h-full w-auto object-contain mix-blend-multiply" />
      </div>
    </Link>
  );
}

function TradeInSlide({ slug }: { slug: string }) {
  const phones = ['iPhone 13', 'iPhone 15 Pro', 'iPhone 17 Pro'].map((name) => findAppleModel(name)).filter(Boolean);
  return (
    <Link
      href={`/c/${slug}/plan-canje`}
      className="grid min-h-[420px] items-center gap-4 bg-gradient-to-br from-[#fdf3e7] to-[#f3e3cf] px-6 py-10 sm:min-h-[480px] sm:grid-cols-2 sm:px-14"
    >
      <div className="order-2 space-y-3 text-center sm:order-1 sm:text-left">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold">
          <RefreshCw className="size-3.5" /> Plan canje
        </span>
        <h2 className="text-4xl font-semibold tracking-tight sm:text-6xl">Tu usado vale.</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground">
          Cotizar mi iPhone <ArrowRight className="size-4" />
        </span>
      </div>
      <div className="order-1 flex h-56 items-end justify-center gap-3 sm:order-2 sm:h-[400px]">
        {phones.map((model, i) =>
          model ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={model.slug} src={appleModelImage(model)} alt="" className={`w-auto object-contain mix-blend-multiply ${i === 1 ? 'h-full' : 'h-4/5'}`} />
          ) : null,
        )}
      </div>
    </Link>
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
  const categories = groupByCategory(devices);
  const perks = buildPerks(catalog.checkout);
  // Featured: newest units first, one per model, up to 4 slides.
  const featured = groupByModel(
    [...devices].sort((a, b) => Number(NEW_CONDITIONS.has(b.condition)) - Number(NEW_CONDITIONS.has(a.condition))),
  )
    .slice(0, 4)
    .map((entry) => entry.first);
  const slides: ReactNode[] = featured.map((device) => <DeviceSlide key={device.id} slug={slug} device={device} />);
  if (catalog.tradeInEnabled) slides.splice(1, 0, <TradeInSlide key="trade-in" slug={slug} />);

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
    ...(catalog.tradeInEnabled
      ? [{ key: 'TRADE_IN', label: 'Plan canje', href: `/c/${slug}/plan-canje`, image: '/apple-models/iphone-15-pro/blue-titanium.webp' }]
      : []),
  ];

  return (
    <div>
      <HeroCarousel slides={slides} />

      {tiles.length ? (
        <nav id="productos" aria-label="Categorías" className="apple-scroller flex scroll-mt-16 justify-start gap-4 overflow-x-auto px-4 pt-10 pb-2 sm:justify-center sm:gap-8 sm:px-6">
          {tiles.map((entry) => (
            <Link key={entry.key} href={entry.href} className="group flex w-24 shrink-0 flex-col items-center gap-3 text-center text-sm font-medium sm:w-28">
              <span className="flex size-24 items-center justify-center overflow-hidden rounded-full bg-secondary p-4 transition-transform duration-300 group-hover:scale-105 sm:size-28">
                <CatalogImage src={entry.image} alt="" className="max-h-full w-auto object-contain" />
              </span>
              <span className="leading-tight">{entry.label}</span>
            </Link>
          ))}
        </nav>
      ) : null}

      {perks.length ? (
        <ul className="mx-4 mt-10 flex flex-wrap justify-center gap-x-10 gap-y-4 sm:mx-6">
          {perks.map((perk) => (
            <li key={perk.title} className="flex items-center gap-2.5">
              <perk.icon className="size-6 shrink-0 text-primary" strokeWidth={1.5} aria-hidden="true" />
              <span className="text-sm font-medium">{perk.title}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
