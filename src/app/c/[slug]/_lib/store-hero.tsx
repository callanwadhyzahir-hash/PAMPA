'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowRight } from 'lucide-react';

import { formatMoney } from '@/lib/format';
import type { StorefrontCatalog, StorefrontProduct } from '@/services/storefront/storefront.service';

import { storeBrand, type StoreBrand } from './brand';
import { buildPerks } from './perks';
import type { HeroCutout } from './use-cutout';
import { Wordmark } from './wordmark';

const LAYERS = 9;

/** Terrain layers that sink into a valley behind the product; they part on scroll. */
function ValleyLayers() {
  return (
    <svg
      viewBox="0 0 1440 800"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full"
      aria-hidden="true"
    >
      {Array.from({ length: LAYERS }, (_, index) => {
        const y = 250 + index * 62;
        const half = 470 - index * 34;
        const depth = 300 - index * 22;
        return (
          <path
            key={index}
            className="valley-layer"
            style={{ '--layer': index } as CSSProperties}
            d={`M-40 ${y} H${720 - half} L${720 - half * 0.28} ${y + depth} H${720 + half * 0.28} L${720 + half} ${y} H1480 V900 H-40 Z`}
          />
        );
      })}
    </svg>
  );
}

/** The brand logo, revealed with a wipe and crossed by a light that follows its shape. */
function BrandLogo({ brand, name }: { brand: StoreBrand; name: string }) {
  return (
    <h1 className="w-full max-w-5xl self-center pt-4 sm:pt-10">
      <span className="sr-only">{name}</span>
      <span className="brand-logo" style={{ '--logo': `url(${brand.logo})` } as CSSProperties} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand artwork */}
        <img src={brand.logo} alt="" className="block h-auto w-full" />
        <span className="brand-shine" />
      </span>
    </h1>
  );
}

/** Endless band of what the store does, under the opening. */
function BrandTicker({ words }: { words: string[] }) {
  const run = [...words, ...words];
  return (
    <div className="brand-ticker relative border-t border-border py-4" aria-hidden="true">
      <div className="brand-ticker-track">
        {[0, 1].map((copy) => (
          <span key={copy} className="flex shrink-0 items-center">
            {run.map((word, index) => (
              <span key={`${copy}-${index}`} className="flex items-center text-2xl font-light tracking-[0.18em] uppercase sm:text-3xl">
                <span className="px-6 sm:px-10">{word}</span>
                <span className="brand-ticker-dot" />
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

const SLIDE_MS = 5000;

export interface HeroSlide {
  product: StorefrontProduct;
  /** Photo already cut out of its white backdrop (see prepareHeroCutout). */
  cutout: HeroCutout;
}

/** One product standing in the valley, in full color and without backdrop. */
function ValleySlide({ slide, state }: { slide: HeroSlide; state: 'active' | 'before' | 'after' }) {
  return (
    <span className="valley-slide" data-state={state} aria-hidden={state !== 'active'}>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated in the browser */}
      <img
        src={slide.cutout.url}
        alt={slide.product.name}
        className="valley-product max-h-[260px] max-w-[85vw] sm:max-h-[380px] lg:max-h-[460px]"
      />
    </span>
  );
}

/** Store opening: the name at full width and the best product of each category taking turns in the valley. */
export function StoreHero({
  slug,
  catalog,
  slides,
}: {
  slug: string;
  catalog: StorefrontCatalog;
  slides: HeroSlide[];
}) {
  const perks = buildPerks(catalog.checkout);
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const index = count ? current % count : 0;
  const product = slides[index]?.product ?? null;
  useEffect(() => {
    if (count < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => setCurrent((value) => (value + 1) % count), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [count, current, paused]);
  const brand = storeBrand(slug);
  const sceneRef = useRef<HTMLElement>(null);
  const followPointer = (event: PointerEvent<HTMLElement>) => {
    const scene = sceneRef.current;
    if (!scene || event.pointerType !== 'mouse') return;
    const box = scene.getBoundingClientRect();
    scene.style.setProperty('--spot-x', `${event.clientX - box.left}px`);
    scene.style.setProperty('--spot-y', `${event.clientY - box.top}px`);
  };
  const nameSize = `clamp(2.75rem, ${Math.round(158 / Math.max(catalog.displayName.length, 6))}vw, 15.5rem)`;

  return (
    <section
      ref={sceneRef}
      onPointerMove={brand ? followPointer : undefined}
      className="store-night store-bleed relative isolate overflow-hidden"
    >
      <ValleyLayers />
      {brand ? <span className="brand-spot" aria-hidden="true" /> : null}
      <div className="relative mx-auto flex min-h-[min(860px,calc(100svh-72px))] max-w-7xl flex-col px-4 pt-6 pb-6 sm:px-6 sm:pt-8 sm:pb-8">
        {brand ? (
          <BrandLogo brand={brand} name={catalog.displayName} />
        ) : (
          <h1 className="text-center leading-[0.82] break-words" style={{ fontSize: nameSize }}>
            <Wordmark name={catalog.displayName} />
          </h1>
        )}
        {catalog.description ? (
          <p className="mx-auto mt-6 max-w-xl text-center text-base text-muted-foreground">{catalog.description}</p>
        ) : null}

        {product ? (
          <Link
            href={`/c/${slug}/producto/${product.id}`}
            aria-label={product.name}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            className={`group relative grid min-h-[300px] flex-1 items-end justify-items-center overflow-hidden ${brand ? 'mt-10 sm:mt-14' : '-mt-2 sm:-mt-8 lg:-mt-14'}`}
          >
            <span className="valley-glow" aria-hidden="true" />
            {slides.map((slide, position) => (
              <ValleySlide
                key={slide.product.id}
                slide={slide}
                state={position === index ? 'active' : position === (index + 1) % count ? 'after' : 'before'}
              />
            ))}
          </Link>
        ) : (
          <div className="flex-1" />
        )}

        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          {product ? (
            <div className="max-w-sm">
            <Link key={product.id} href={`/c/${slug}/producto/${product.id}`} className="valley-caption group block">
              {product.category ? <span className="block text-xs tracking-[0.18em] text-muted-foreground uppercase">{product.category.name}</span> : null}
              <span className="block text-lg leading-snug font-medium">{product.name}</span>
              <span className="mt-1 inline-flex items-center gap-2 text-muted-foreground tabular-nums">
                {product.price ? formatMoney(product.price) : 'Ver producto'}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
            {count > 1 ? (
              <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Productos destacados">
                {slides.map(({ product: item }, position) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={position === index}
                    aria-label={item.category?.name ?? item.name}
                    onClick={() => setCurrent(position)}
                    className={`h-1.5 rounded-full bg-current transition-all ${position === index ? 'w-6 opacity-90' : 'w-1.5 opacity-30 hover:opacity-60'}`}
                  />
                ))}
              </div>
            ) : null}
            </div>
          ) : (
            <span />
          )}
          <a href="#productos" className="store-buy brand-cta inline-flex h-13 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold">
            Ver productos <ArrowDown className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>

      {brand ? <BrandTicker words={brand.ticker} /> : null}

      {perks.length > 0 ? (
        <ul className="relative mx-auto flex max-w-7xl flex-wrap gap-x-10 gap-y-3 border-t border-border px-4 py-5 sm:px-6">
          {perks.map((perk) => (
            <li key={perk.title} className="flex items-center gap-2.5 text-sm">
              <perk.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {perk.title}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
