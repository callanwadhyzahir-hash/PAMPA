'use client';

import Link from 'next/link';
import { BatteryMedium, Smartphone } from 'lucide-react';

import { catalogImageFor } from '@/lib/apple-catalog';
import { formatMoney } from '@/lib/format';
import type { StorefrontDevice } from '@/services/storefront/storefront.service';

/** Seller photo first, then the official model/color image. */
export function deviceListingImage(device: Pick<StorefrontDevice, 'photos' | 'model' | 'color'>): string | null {
  return device.photos[0] ?? catalogImageFor(device.model, device.color);
}

export function usdReference(value: string | null) {
  if (!value) return null;
  return `U$S ${Number(value).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
}

export function DeviceCard({ slug, device }: { slug: string; device: StorefrontDevice }) {
  const href = `/c/${slug}/equipo/${encodeURIComponent(device.id)}`;
  const image = deviceListingImage(device);
  const isNew = device.condition === 'NEW_SEALED' || device.condition === 'NEW_OPEN';

  return (
    <article className="group flex flex-col">
      <Link href={href} aria-label={device.title} className="relative block overflow-hidden rounded-xl border border-border bg-white">
        <div className="flex aspect-[4/5] items-center justify-center p-4">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={device.title}
              loading="lazy"
              className={`size-full transition-transform duration-500 ease-out group-hover:scale-[1.04] ${device.photos.length ? 'object-cover' : 'object-contain'}`}
            />
          ) : (
            <Smartphone className="size-12 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium shadow-sm ${
              isNew ? 'bg-foreground text-background' : 'bg-card/95 text-foreground'
            }`}
          >
            {device.conditionLabel}
            {device.grade ? ` · ${device.grade}` : ''}
          </span>
          {device.availability === 'LOW_STOCK' && device.kind === 'GROUP' ? (
            <span className="rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-medium text-warning shadow-sm">
              Últimas unidades
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-1 pt-3">
        <Link href={href} className="line-clamp-2 text-sm leading-snug text-foreground decoration-1 underline-offset-4 hover:underline">
          {device.title}
        </Link>
        {device.batteryHealth !== null ? (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <BatteryMedium className="size-3.5" aria-hidden="true" /> Batería {device.batteryHealth}%
          </p>
        ) : null}
        <p className="mt-auto pt-1 text-[15px] font-semibold tracking-tight">
          {device.priceArs ? formatMoney(device.priceArs) : <span className="text-sm font-normal text-muted-foreground">Consultar precio</span>}
        </p>
        {device.priceUsd ? <p className="text-xs text-muted-foreground">{usdReference(device.priceUsd)}</p> : null}
      </div>
    </article>
  );
}
